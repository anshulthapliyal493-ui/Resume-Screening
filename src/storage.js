let database;
const GEMINI_KEY = "fieldnote-screening:gemini-api-key";
let temporaryGeminiKey;

export function getGeminiKey() {
  if (temporaryGeminiKey !== undefined) return temporaryGeminiKey;
  try {
    return localStorage.getItem(GEMINI_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setGeminiKey(key) {
  try {
    if (key) localStorage.setItem(GEMINI_KEY, key);
    else localStorage.removeItem(GEMINI_KEY);
    temporaryGeminiKey = undefined;
  } catch {
    temporaryGeminiKey = key;
  }
}

function open() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("fieldnote-screening", 2);
    request.onupgradeneeded = (event) => {
      const db = request.result;
      if (event.oldVersion < 1) {
        db.createObjectStore("projects", { keyPath: "id" });
        const files = db.createObjectStore("files", { keyPath: "id" });
        files.createIndex("projectId", "projectId");
      }
      db.createObjectStore("hiringProjects", { keyPath: "id" });
      const roles = db.createObjectStore("roles", { keyPath: "id" });
      roles.createIndex("hiringProjectId", "hiringProjectId");
      roles.createIndex("nameWithinProject", ["hiringProjectId", "nameKey"], { unique: true });
      request.transaction.objectStore("projects").createIndex("roleId", "roleId");
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => {
        request.result.close();
        database = undefined;
      };
      resolve(request.result);
    };
    request.onerror = () => { database = undefined; reject(request.error); };
  });
  return database;
}

async function transaction(stores, mode, run) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    tx.onabort = () => reject(tx.error ?? new Error("The storage operation was cancelled."));
    let result;
    try { result = run(tx); }
    catch (error) { tx.abort(); reject(error); }
    tx.oncomplete = () => resolve(result?.result);
  });
}

export const getProjects = () => transaction(["projects"], "readonly", tx => tx.objectStore("projects").getAll());
export const getProject = (id) => transaction(["projects"], "readonly", tx => tx.objectStore("projects").get(id));
export const getRoleScreenings = (id) => transaction(["projects"], "readonly", tx => tx.objectStore("projects").index("roleId").getAll(id));
export const getHiringProjects = () => transaction(["hiringProjects"], "readonly", tx => tx.objectStore("hiringProjects").getAll());
export const getHiringProject = (id) => transaction(["hiringProjects"], "readonly", tx => tx.objectStore("hiringProjects").get(id));
export const saveHiringProject = (project) => transaction(["hiringProjects"], "readwrite", tx => tx.objectStore("hiringProjects").put(project));
export const getAllRoles = () => transaction(["roles"], "readonly", tx => tx.objectStore("roles").getAll());
export const getRoles = (id) => transaction(["roles"], "readonly", tx => tx.objectStore("roles").index("hiringProjectId").getAll(id));
export const getRole = (id) => transaction(["roles"], "readonly", tx => tx.objectStore("roles").get(id));
export const saveRole = (role) => transaction(["roles"], "readwrite", tx => tx.objectStore("roles").put(role));
export const getFile = (id) => transaction(["files"], "readonly", tx => tx.objectStore("files").get(id));
export const getFiles = (projectId) => transaction(["files"], "readonly", tx => tx.objectStore("files").index("projectId").getAll(projectId));

export function saveProject(project, newFiles = [], removedIds = [], expectedUpdatedAt) {
  let changed = false;
  return transaction(["projects", "files"], "readwrite", tx => {
    const projects = tx.objectStore("projects");
    const write = () => {
      projects.put(project);
      const files = tx.objectStore("files");
      removedIds.forEach(id => files.delete(id));
      newFiles.forEach(file => files.put({ ...file, projectId: project.id }));
    };
    if (expectedUpdatedAt === undefined) {
      write();
      return;
    }
    const request = projects.get(project.id);
    request.onsuccess = () => {
      changed = request.result?.updatedAt !== expectedUpdatedAt;
      if (!changed) write();
    };
  }).then(() => {
    if (changed) throw new Error("This screening changed in another tab. Reload to continue.");
  });
}

export function deleteProject(projectId) {
  return transaction(["projects", "files"], "readwrite", tx => {
    tx.objectStore("projects").delete(projectId);
    const cursor = tx.objectStore("files").index("projectId").openCursor(projectId);
    cursor.onsuccess = () => {
      if (cursor.result) {
        cursor.result.delete();
        cursor.result.continue();
      }
    };
  });
}
