class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function defaultSharedState() {
  return {
    accounts: [], session: null, offers: [], received: [], reports: [], log: [], proposals: [], verified: [],
    settings: { registrationOpen: true, requireOrgVerification: true },
    library: [], categories: [], projects: [], posts: [], threads: []
  };
}

function sameValue(left, right) {
  const normalize = (value) => {
    if (Array.isArray(value)) return value.map(normalize);
    if (value && typeof value === "object") {
      return Object.fromEntries(Object.keys(value).sort().map((key) => [key, normalize(value[key])]));
    }
    return value;
  };
  return JSON.stringify(normalize(left)) === JSON.stringify(normalize(right));
}

function withoutLegacyCredentials(account) {
  if (!account || typeof account !== "object") return account;
  const { salt, hash, verifyCode, resetCode, ...profile } = account;
  void salt; void hash; void verifyCode; void resetCode;
  return profile;
}

function mergeScopedCollection(previous, incoming, field, auth, access) {
  if (!Array.isArray(incoming)) throw new ApiError(400, `La collection ${field} est invalide.`);
  const uid = auth.uid;
  const oldItems = new Map((previous[field] || []).map((item) => [item.id, item]));
  const newItems = new Map();
  for (const item of incoming) {
    if (!item || typeof item.id !== "string" || newItems.has(item.id)) {
      throw new ApiError(400, `La collection ${field} contient un identifiant invalide ou dupliqué.`);
    }
    newItems.set(item.id, item);
  }

  const merged = [];
  for (const [id, oldItem] of oldItems) {
    const nextItem = newItems.get(id);
    if (!access.canRead(oldItem, uid)) {
      merged.push(oldItem);
      continue;
    }
    if (!nextItem) {
      if (!access.canDelete(oldItem, uid)) throw new ApiError(403, `Tu ne peux pas supprimer cet élément de ${field}.`);
      continue;
    }
    if (!sameValue(oldItem, nextItem) && !access.canUpdate(oldItem, nextItem, uid)) {
      throw new ApiError(403, `Tu ne peux pas modifier cet élément de ${field}.`);
    }
    merged.push(nextItem);
  }
  for (const [id, item] of newItems) {
    if (oldItems.has(id)) continue;
    if (!access.canCreate(item, uid)) throw new ApiError(403, `Tu ne peux pas créer cet élément de ${field}.`);
    merged.push(item);
  }
  return merged;
}

function validateAccountChanges(previous, incoming, auth) {
  if (!Array.isArray(incoming.accounts)) throw new ApiError(400, "La liste des comptes est invalide.");
  const role = auth.role;
  const canManageUsers = role === "admin" || role === "superadmin";
  const oldAccounts = new Map((previous.accounts || []).map((account) => [account.id, account]));
  const newAccounts = new Map(incoming.accounts.map((account) => [account.id, account]));
  if (newAccounts.size !== incoming.accounts.length) throw new ApiError(400, "La liste des comptes contient des identifiants dupliqués.");
  const email = String(auth.email || "").toLowerCase();

  for (const [id, oldAccount] of oldAccounts) {
    const newAccount = newAccounts.get(id);
    if (sameValue(withoutLegacyCredentials(oldAccount), withoutLegacyCredentials(newAccount))) continue;
    if (!newAccount) {
      if (!canManageUsers || (["admin", "superadmin"].includes(oldAccount.role) && role !== "superadmin")) {
        throw new ApiError(403, "Seule l’administration autorisée peut retirer ce compte.");
      }
      continue;
    }
    if (id !== auth.uid && !canManageUsers) throw new ApiError(403, "Tu ne peux pas modifier le profil d’un autre compte.");
    if (id === auth.uid && !canManageUsers) {
      for (const key of ["id", "email", "role", "status", "createdAt", "emailVerified"]) {
        if (!sameValue(oldAccount[key], newAccount[key])) throw new ApiError(403, `Le champ ${key} ne peut pas être modifié ici.`);
      }
    }
    if (["admin", "superadmin"].includes(newAccount.role) && role !== "superadmin") {
      throw new ApiError(403, "Seul le super administrateur peut gérer les rôles d’administration.");
    }
  }
  for (const [id, account] of newAccounts) {
    if (oldAccounts.has(id)) continue;
    const allowedRole = account.role === role && ["student", "organization", "superadmin"].includes(role);
    if (id !== auth.uid || !email || String(account.email).toLowerCase() !== email || !allowedRole) {
      throw new ApiError(403, "Un compte ne peut être créé que par son propriétaire et avec un rôle standard.");
    }
  }
}

function prepareSharedChanges(previous, incoming, auth) {
  if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) throw new ApiError(400, "Les données partagées sont invalides.");
  const uid = auth.uid;
  const role = auth.role;
  const isAdmin = role === "admin" || role === "superadmin";
  const account = (previous.accounts || []).find((item) => item.id === uid);
  const email = String(auth.email || "").toLowerCase();
  const oldAccounts = new Map((previous.accounts || []).map((item) => [item.id, item]));
  if (!Array.isArray(incoming.accounts)) throw new ApiError(400, "La liste des comptes est invalide.");
  const accounts = incoming.accounts.map((item) => {
    if (!item || typeof item.id !== "string") throw new ApiError(400, "La liste des comptes contient un élément invalide.");
    const old = oldAccounts.get(item.id);
    if (old && !isAdmin && item.id !== uid) return old;
    if (old && item.id === uid) return {
      ...old, ...item, id: old.id, email: old.email, role: old.role, status: old.status,
      createdAt: old.createdAt, emailVerified: old.emailVerified
    };
    return item;
  });
  const changes = { ...incoming, accounts };
  if (!isAdmin) changes.settings = previous.settings;

  changes.offers = mergeScopedCollection(previous, incoming.offers, "offers", auth, {
    canRead: (item) => isAdmin || item.ownerId === uid || item.status === "Validée",
    canCreate: (item) => !isAdmin && role === "organization" && account?.org?.verification === "Vérifiée" && item.ownerId === uid && item.status === "En attente",
    canUpdate: (old, next) => isAdmin || (role === "organization" && old.ownerId === uid && next.ownerId === old.ownerId &&
      next.reviewNote === old.reviewNote && next.reviewedAt === old.reviewedAt && (next.status === old.status || next.status === "Retirée")),
    canDelete: (item) => isAdmin || (role === "organization" && item.ownerId === uid)
  });
  changes.received = mergeScopedCollection(previous, incoming.received, "received", auth, {
    canRead: (item) => isAdmin || item.ownerId === uid || item.applicantId === uid,
    canCreate: (item) => !isAdmin && role === "student" && item.applicantId === uid && item.applicantEmail?.toLowerCase() === email &&
      (previous.verified || []).some((offer) => offer.id === item.offerId && offer.ownerId === item.ownerId),
    canUpdate: (old, next) => isAdmin || (old.ownerId === uid && next.ownerId === old.ownerId && next.applicantId === old.applicantId &&
      next.offerId === old.offerId && next.applicantEmail === old.applicantEmail && next.applicantName === old.applicantName),
    canDelete: () => isAdmin
  });
  changes.reports = mergeScopedCollection(previous, incoming.reports, "reports", auth, {
    canRead: (item) => isAdmin || item.reporter === email,
    canCreate: (item) => !isAdmin && item.reporter === email,
    canUpdate: () => isAdmin, canDelete: () => isAdmin
  });
  changes.log = mergeScopedCollection(previous, incoming.log, "log", auth, {
    canRead: (item) => isAdmin || item.actor === email,
    canCreate: (item) => item.actor === email, canUpdate: () => false, canDelete: () => false
  });
  changes.proposals = mergeScopedCollection(previous, incoming.proposals, "proposals", auth, {
    canRead: (item) => isAdmin || item.ownerId === uid,
    canCreate: (item) => !isAdmin && role === "student" && item.ownerId === uid,
    canUpdate: (old, next) => isAdmin || (old.ownerId === uid && next.ownerId === old.ownerId),
    canDelete: (item) => isAdmin || item.ownerId === uid
  });
  changes.verified = mergeScopedCollection(previous, incoming.verified, "verified", auth, {
    canRead: () => true,
    canCreate: () => isAdmin,
    canUpdate: () => isAdmin,
    canDelete: (item) => isAdmin || (role === "organization" && item.ownerId === uid)
  });
  changes.library = mergeScopedCollection(previous, incoming.library, "library", auth, {
    canRead: () => true,
    canCreate: (item) => item.depositorId === uid,
    canUpdate: (old, next) => old.depositorId === uid && next.depositorId === old.depositorId,
    canDelete: (item) => item.depositorId === uid || isAdmin
  });
  changes.categories = mergeScopedCollection(previous, incoming.categories, "categories", auth, {
    canRead: () => true, canCreate: (item) => item.creatorId === uid,
    canUpdate: (old, next) => old.creatorId === uid && next.creatorId === old.creatorId,
    canDelete: (item) => item.creatorId === uid || isAdmin
  });
  changes.projects = mergeScopedCollection(previous, incoming.projects, "projects", auth, {
    canRead: (item) => item.ownerId === uid || item.visibility === "Public",
    canCreate: (item) => item.ownerId === uid,
    canUpdate: (old, next) => old.ownerId === uid && next.ownerId === old.ownerId,
    canDelete: (item) => item.ownerId === uid || isAdmin
  });
  changes.posts = mergeScopedCollection(previous, incoming.posts, "posts", auth, {
    canRead: () => true, canCreate: (item) => item.authorId === uid,
    canUpdate: (old, next) => {
      if (isAdmin || old.authorId === uid) return true;
      const oldHelpers = old.helpers || [];
      const nextHelpers = next.helpers || [];
      return sameValue({ ...old, helpers: [] }, { ...next, helpers: [] }) &&
        oldHelpers.every((helper) => nextHelpers.some((candidate) => sameValue(helper, candidate))) &&
        nextHelpers.every((helper) => helper.id === uid || oldHelpers.some((candidate) => candidate.id === helper.id));
    },
    canDelete: (item) => item.authorId === uid || isAdmin
  });
  changes.threads = mergeScopedCollection(previous, incoming.threads, "threads", auth, {
    canRead: (item) => (item.memberIds || []).includes(uid),
    canCreate: (item) => item.createdBy === uid && (item.memberIds || []).includes(uid),
    canUpdate: (old, next) => {
      if (isAdmin) return true;
      if (!(old.memberIds || []).includes(uid) || old.kind !== next.kind || old.name !== next.name ||
          old.createdBy !== next.createdBy || !sameValue(old.memberIds, next.memberIds)) return false;
      const oldMessages = new Map((old.messages || []).map((message) => [message.id, message]));
      const nextMessages = new Map((next.messages || []).map((message) => [message.id, message]));
      for (const [id, message] of oldMessages) {
        const updated = nextMessages.get(id);
        if (!updated) {
          if (message.authorId !== uid) return false;
          continue;
        }
        if (sameValue(message, updated)) continue;
        if (message.authorId === uid) {
          if (updated.authorId !== message.authorId || updated.at !== message.at) return false;
          continue;
        }
        if (message.viewOnce || message.attachment?.viewOnce) {
          const oldViewed = Array.isArray(message.viewedBy) ? message.viewedBy : [];
          const nextViewed = Array.isArray(updated.viewedBy) ? updated.viewedBy : [];
          const addedOnlySelf =
            oldViewed.every((id) => nextViewed.includes(id)) &&
            nextViewed.every((id) => id === uid || oldViewed.includes(id));
          const oldAtt = message.attachment ? { ...message.attachment, expiresAt: "" } : undefined;
          const nextAtt = updated.attachment ? { ...updated.attachment, expiresAt: "" } : undefined;
          if (
            addedOnlySelf &&
            sameValue(
              { ...message, viewedBy: [], attachment: oldAtt },
              { ...updated, viewedBy: [], attachment: nextAtt },
            )
          ) {
            continue;
          }
        }
        return false;
      }
      for (const [id, message] of nextMessages) if (!oldMessages.has(id) && message.authorId !== uid) return false;
      const oldReads = old.reads || {};
      const nextReads = next.reads || {};
      for (const [readerId, at] of Object.entries(oldReads)) if (readerId !== uid && nextReads[readerId] !== at) return false;
      return Object.keys(nextReads).every((readerId) => readerId === uid || oldReads[readerId] === nextReads[readerId]);
    },
    canDelete: (item) => item.createdBy === uid || isAdmin
  });

  validateAccountChanges(previous, changes, auth);
  return changes;
}

function publicSharedState(state, auth) {
  const uid = auth.uid;
  const isAdmin = auth.role === "admin" || auth.role === "superadmin";
  const email = String(auth.email || "").toLowerCase();
  const accounts = (state.accounts || []).map((account) => {
    const profile = withoutLegacyCredentials(account);
    if (isAdmin || account.id === uid) return profile;
    const { prefs, ...publicProfile } = profile;
    return {
      ...publicProfile,
      email: account.prefs?.showEmail ? account.email : "",
      ...(account.prefs?.showPhone ? { phone: account.phone } : {})
    };
  });
  return {
    ...state,
    accounts,
    settings: isAdmin ? state.settings : { registrationOpen: true, requireOrgVerification: true },
    offers: (state.offers || []).filter((item) => isAdmin || item.ownerId === uid || item.status === "Validée"),
    received: (state.received || []).filter((item) => isAdmin || item.ownerId === uid || item.applicantId === uid),
    reports: (state.reports || []).filter((item) => isAdmin || item.reporter === email),
    log: (state.log || []).filter((item) => isAdmin || item.actor === email),
    proposals: (state.proposals || []).filter((item) => isAdmin || item.ownerId === uid),
    verified: state.verified || [],
    projects: (state.projects || []).filter((item) => item.ownerId === uid || item.visibility === "Public"),
    threads: (state.threads || []).filter((item) => (item.memberIds || []).includes(uid))
  };
}

module.exports = { ApiError, defaultSharedState, sameValue, withoutLegacyCredentials, prepareSharedChanges, publicSharedState };
