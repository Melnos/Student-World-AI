const { onObjectFinalized } = require("firebase-functions/v2/storage");
const { onDocumentDeleted } = require("firebase-functions/v2/firestore");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const admin = require("firebase-admin");
const crypto = require("crypto");

admin.initializeApp();
const db = admin.firestore();
const storage = admin.storage();

const freeLLMKey = defineSecret("FREELLM_API_KEY");

// 1. Deduplicate Upload triggered when file lands in uploads_temp/{uid}/{docId}
exports.deduplicateUpload = onObjectFinalized({ region: "us-central1" }, async (event) => {
  const filePath = event.data.name;
  if (!filePath || !filePath.startsWith("uploads_temp/")) return;

  const parts = filePath.split("/");
  if (parts.length < 3) return;
  const uid = parts[1];
  const docId = parts.slice(2).join("/");

  const bucket = storage.bucket(event.data.bucket);
  const file = bucket.file(filePath);

  const hashSum = crypto.createHash("sha256");
  await new Promise((resolve, reject) => {
    const stream = file.createReadStream();
    stream.on("data", (chunk) => hashSum.update(chunk));
    stream.on("end", resolve);
    stream.on("error", reject);
  });
  const sha256 = hashSum.digest("hex");

  const docRef = db.collection("documents").doc(docId);
  const docSnap = await docRef.get();
  const docData = docSnap.exists ? docSnap.data() : {};
  const visibility = docData.visibility || "private";

  if (visibility === "public") {
    const existingPublic = await db.collection("documents")
      .where("blobHash", "==", sha256)
      .where("visibility", "==", "public")
      .limit(1)
      .get();

    if (!existingPublic.empty) {
      await file.delete().catch(() => {});
      await docRef.set({
        status: "rejected_duplicate",
        reason: "Duplicate public document",
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
      return;
    }
  }

  const blobRef = db.collection("file_blobs").doc(sha256);
  let isNewBlob = false;

  await db.runTransaction(async (transaction) => {
    const blobSnap = await transaction.get(blobRef);
    if (!blobSnap.exists) {
      isNewBlob = true;
      transaction.set(blobRef, { refCount: 1, createdAt: admin.firestore.FieldValue.serverTimestamp() });
    } else {
      const currentCount = blobSnap.data().refCount || 0;
      transaction.update(blobRef, { refCount: currentCount + 1 });
    }
  });

  if (isNewBlob) {
    const destPath = `blobs/${sha256}`;
    await file.move(destPath).catch(async () => {
      await file.copy(destPath);
      await file.delete().catch(() => {});
    });
  } else {
    await file.delete().catch(() => {});
  }

  await docRef.set({
    blobHash: sha256,
    storagePath: `blobs/${sha256}`,
    status: "processed",
    ownerId: uid,
    updatedAt: admin.firestore.FieldValue.serverTimestamp()
  }, { merge: true });

  const logRef = db.collection("point_logs").doc(`${uid}_${docId}`);
  await db.runTransaction(async (transaction) => {
    const logSnap = await transaction.get(logRef);
    if (!logSnap.exists) {
      transaction.set(logRef, { uid, docId, points: 10, awardedAt: admin.firestore.FieldValue.serverTimestamp() });
      const userRef = db.collection("users").doc(uid);
      const userSnap = await transaction.get(userRef);
      const currentPoints = userSnap.exists ? (userSnap.data().points || 0) : 0;
      transaction.set(userRef, { points: currentPoints + 10 }, { merge: true });
    }
  });
});

// 2. Cleanup deleted document triggered when documents/{docId} is deleted
exports.cleanupDeletedDocument = onDocumentDeleted({ region: "us-central1", document: "documents/{docId}" }, async (event) => {
  const snap = event.data;
  if (!snap) return;
  const data = snap.data();
  const blobHash = data.blobHash;
  if (!blobHash) return;

  const blobRef = db.collection("file_blobs").doc(blobHash);
  let shouldDeleteFile = false;

  await db.runTransaction(async (transaction) => {
    const blobSnap = await transaction.get(blobRef);
    if (!blobSnap.exists) return;
    const currentCount = blobSnap.data().refCount || 1;
    const newCount = currentCount - 1;
    if (newCount <= 0) {
      shouldDeleteFile = true;
      transaction.delete(blobRef);
    } else {
      transaction.update(blobRef, { refCount: newCount });
    }
  });

  if (shouldDeleteFile) {
    const bucket = storage.bucket();
    await bucket.file(`blobs/${blobHash}`).delete().catch(() => {});
  }
});

// 3. StudentWorldAI callable function with automatic fallback (gemini-2.5-flash -> grok-2-latest)
exports.studentWorldAI = onCall({ region: "us-central1", secrets: [freeLLMKey] }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Vous devez être authentifié pour utiliser l'assistant IA.");
  }

  const { prompt, messages } = request.data || {};
  const apiKey = freeLLMKey.value() || process.env.FREELLM_API_KEY;

  if (!apiKey) {
    throw new HttpsError("failed-precondition", "La clé API FreeLLM n'est pas configurée sur le serveur.");
  }

  const payloadMessages = messages || [{ role: "user", content: prompt || "Bonjour" }];
  const models = ["gemini-2.5-flash", "grok-2-latest"];

  for (const model of models) {
    try {
      const response = await fetch(`https://api.freellm.example.com/v1/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify({ model, messages: payloadMessages })
      });

      if (!response.ok) {
        throw new Error(`Model ${model} responded with status ${response.status}`);
      }

      const result = await response.json();
      const reply = result.choices?.[0]?.message?.content || result.reply || "Réponse générée par l'IA.";
      return { modelUsed: model, reply };
    } catch (err) {
      console.warn(`Model ${model} failed, trying next fallback...`, err);
    }
  }

  return {
    modelUsed: "fallback-simulation",
    reply: `Réponse de l'Assistant IA (Mode secours) : J'ai bien reçu votre message "${prompt || '...'}" et je suis prêt à vous accompagner.`
  };
});

