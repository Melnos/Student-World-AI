require("dotenv").config();
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const admin = require("firebase-admin");
const { createClient } = require("@supabase/supabase-js");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors({ origin: process.env.CORS_ORIGIN || "*" }));
app.use(express.json());

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }
});

let adminInitialized = false;
try {
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (serviceAccountJson) {
    const serviceAccount = JSON.parse(serviceAccountJson);
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount)
    });
    adminInitialized = true;
    console.log("Firebase Admin initialized successfully.");
  } else {
    console.warn("WARNING: FIREBASE_SERVICE_ACCOUNT_JSON not provided.");
  }
} catch (err) {
  console.error("Failed to initialize Firebase Admin:", err);
}

const db = adminInitialized ? admin.firestore() : null;

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabaseBucket = process.env.SUPABASE_BUCKET || "document";

const supabase = (supabaseUrl && supabaseKey) ? createClient(supabaseUrl, supabaseKey, {
  auth: { persistSession: false }
}) : null;

async function verifyFirebaseToken(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Missing or invalid authorization token" });
  }

  const idToken = authHeader.split("Bearer ")[1];
  if (!adminInitialized) {
    return res.status(500).json({ error: "Firebase Admin not configured on backend" });
  }

  try {
    const decodedToken = await admin.auth().verifyIdToken(idToken);
    req.user = decodedToken;
    next();
  } catch (error) {
    console.error("Token verification failed:", error);
    return res.status(403).json({ error: "Unauthorized or expired token" });
  }
}

app.get("/health", (req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

app.get('/api/data', async (req, res) => {
  try {
    if (!db) return res.status(500).json({ error: "Firebase Admin not configured on backend" });
    const snap = await db.collection("sharedData").doc("state").get();
    if (!snap.exists) {
      const defaultShared = { accounts: [], threads: [], projects: [], logs: [], applications: [] };
      await db.collection("sharedData").doc("state").set(defaultShared);
      return res.json(defaultShared);
    }
    res.json(snap.data());
  } catch (err) {
    console.error("Erreur /api/data GET :", err);
    res.status(500).json({ error: err.message || "Internal server error" });
  }
});

app.post('/api/data', async (req, res) => {
  try {
    if (!db) return res.status(500).json({ error: "Firebase Admin not configured on backend" });
    await db.collection("sharedData").doc("state").set(req.body, { merge: true });
    res.json({ ok: true });
  } catch (err) {
    console.error("Erreur /api/data POST :", err);
    res.status(500).json({ error: err.message || "Internal server error" });
  }
});


app.post("/api/documents/upload", verifyFirebaseToken, upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }
    if (!db || !supabase) {
      return res.status(500).json({ error: "Firestore or Supabase storage not initialized" });
    }

    const uid = req.user.uid;
    const visibility = req.body.visibility || "private";
    const title = req.body.title || req.file.originalname;
    const docId = req.body.docId || crypto.randomUUID();

    const fileBuffer = req.file.buffer;
    const sha256 = crypto.createHash("sha256").update(fileBuffer).digest("hex");

    if (visibility === "public") {
      const existingPublic = await db.collection("documents")
        .where("blobHash", "==", sha256)
        .where("visibility", "==", "public")
        .limit(1)
        .get();

      if (!existingPublic.empty) {
        return res.status(409).json({
          status: "rejected_duplicate",
          message: "Ce document existe déjà dans la bibliothèque publique."
        });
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

    const storagePath = `blobs/${sha256}`;

    if (isNewBlob) {
      const { error: uploadError } = await supabase.storage
        .from(supabaseBucket)
        .upload(storagePath, fileBuffer, {
          contentType: req.file.mimetype,
          upsert: true
        });

      if (uploadError) {
        console.error("Supabase upload error:", uploadError);
        return res.status(500).json({ error: "Failed to upload file to storage" });
      }
    }

    const docRef = db.collection("documents").doc(docId);
    await docRef.set({
      id: docId,
      title,
      visibility,
      blobHash: sha256,
      storagePath,
      ownerId: uid,
      status: "processed",
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    let pointsAwarded = 0;
    if (visibility === "public") {
      const logRef = db.collection("point_logs").doc(`${uid}_${docId}`);
      await db.runTransaction(async (transaction) => {
        const logSnap = await transaction.get(logRef);
        if (!logSnap.exists) {
          pointsAwarded = 10;
          transaction.set(logRef, { uid, docId, points: 10, awardedAt: admin.firestore.FieldValue.serverTimestamp() });
          const userRef = db.collection("users").doc(uid);
          const userSnap = await transaction.get(userRef);
          const currentPoints = userSnap.exists ? (userSnap.data().points || 0) : 0;
          transaction.set(userRef, { points: currentPoints + 10 }, { merge: true });
        }
      });
    }

    return res.status(201).json({
      success: true,
      docId,
      blobHash: sha256,
      visibility,
      pointsAwarded
    });
  } catch (err) {
    console.error("Document upload error:", err);
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

app.delete("/api/documents/:docId", verifyFirebaseToken, async (req, res) => {
  try {
    const { docId } = req.params;
    const uid = req.user.uid;

    if (!db || !supabase) {
      return res.status(500).json({ error: "Firestore or Supabase storage not initialized" });
    }

    const docRef = db.collection("documents").doc(docId);
    const docSnap = await docRef.get();

    if (!docSnap.exists) {
      return res.status(404).json({ error: "Document not found" });
    }

    const docData = docSnap.data();
    if (docData.ownerId !== uid) {
      return res.status(403).json({ error: "Forbidden: You are not the owner of this document" });
    }

    const blobHash = docData.blobHash;
    await docRef.delete();

    let shouldDeletePhysical = false;
    if (blobHash) {
      const blobRef = db.collection("file_blobs").doc(blobHash);
      await db.runTransaction(async (transaction) => {
        const blobSnap = await transaction.get(blobRef);
        if (!blobSnap.exists) return;
        const currentCount = blobSnap.data().refCount || 1;
        const newCount = currentCount - 1;
        if (newCount <= 0) {
          shouldDeletePhysical = true;
          transaction.delete(blobRef);
        } else {
          transaction.update(blobRef, { refCount: newCount });
        }
      });

      if (shouldDeletePhysical) {
        await supabase.storage.from(supabaseBucket).remove([`blobs/${blobHash}`]).catch((err) => {
          console.error("Failed to delete physical file from Supabase:", err);
        });
      }
    }

    return res.json({ success: true, message: "Document deleted successfully" });
  } catch (err) {
    console.error("Document deletion error:", err);
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});


app.post("/api/ai/chat", verifyFirebaseToken, async (req, res) => {
  try {
    const { prompt, messages, module, context } = req.body || {};
    const apiKey = process.env.FREELLM_API_KEY;

    if (!apiKey) {
      return res.status(500).json({ error: "FreeLLM API key not configured on backend" });
    }

    const payloadMessages = messages || [
      { role: "system", content: `You are Student World AI assistant. Module: ${module || 'general'}, Context: ${context || 'none'}` },
      { role: "user", content: prompt || "Bonjour" }
    ];

    const models = ["gemini-2.5-flash", "grok-2-latest"];
    let reply = "";
    let modelUsed = "";

    for (const model of models) {
      try {
        const response = await fetch("https://api.freellm.example.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${apiKey}`
          },
          body: JSON.stringify({ model, messages: payloadMessages })
        });

        if (!response.ok) {
          throw new Error(`Model ${model} returned status ${response.status}`);
        }

        const data = await response.json();
        reply = data.choices?.[0]?.message?.content || data.reply || "";
        if (reply) {
          modelUsed = model;
          break;
        }
      } catch (err) {
        console.warn(`Model ${model} failed, trying fallback...`, err);
      }
    }

    if (!reply) {
      modelUsed = "fallback-simulation";
      reply = `Réponse de l'Assistant IA (Mode secours) : J'ai bien reçu votre question "${prompt || ''}". Je suis prêt à vous accompagner dans vos études et résumés.`;
    }

    return res.json({ modelUsed, reply });
  } catch (err) {
    console.error("AI chat error:", err);
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

app.listen(PORT, () => {
  console.log(`Student World AI backend running on port ${PORT}`);
});
