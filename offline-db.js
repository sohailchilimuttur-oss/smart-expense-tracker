
(function (global) {
  "use strict";

  const DB_NAME = "smart-expense-tracker-db";
  const DB_VERSION = 1;
  const STORE_EXPENSES = "expenses";
  const STORE_SYNC_QUEUE = "syncQueue";

  let dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;

    dbPromise = new Promise((resolve, reject) => {
      if (!global.indexedDB) {
        reject(new Error("IndexedDB is not supported"));
        return;
      }

      const request = global.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;

        if (!db.objectStoreNames.contains(STORE_EXPENSES)) {
          const store = db.createObjectStore(STORE_EXPENSES, {
            keyPath: "id"
          });
          store.createIndex("date", "date", { unique: false });
        }

        if (!db.objectStoreNames.contains(STORE_SYNC_QUEUE)) {
          db.createObjectStore(STORE_SYNC_QUEUE, {
            keyPath: "opId",
            autoIncrement: true
          });
        }
      };

      request.onsuccess = () => {
        resolve(request.result);
      };

      request.onerror = () => {
        dbPromise = null;
        reject(request.error);
      };
    });

    return dbPromise;
  }

  function txPromise(db, stores, mode, work) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(stores, mode);
      let result;

      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);

      try {
        work(tx, value => {
          result = value;
        });
      } catch (error) {
        try { tx.abort(); } catch (_) {}
        reject(error);
      }
    });
  }

  function makeId() {
    return global.crypto?.randomUUID
      ? global.crypto.randomUUID()
      : "local-" + Date.now() + "-" + Math.random().toString(16).slice(2);
  }

  function normalizeExpense(exp) {
    return {
      ...exp,
      id: String(exp.id || exp._id || makeId()),
      name: exp.name || exp.title || "",
      amount: Number(exp.amount),
      type: exp.type || "expense",
      category: exp.category || "Other",
      date: String(exp.date || new Date().toISOString().slice(0, 10)).slice(0, 10)
    };
  }

  async function getAllExpenses() {
    const db = await openDB();

    return txPromise(db, STORE_EXPENSES, "readonly", (tx, set) => {
      const request = tx.objectStore(STORE_EXPENSES).getAll();
      request.onsuccess = () => set(request.result || []);
    }).then(list =>
      list.sort((a, b) =>
        String(b.date).localeCompare(String(a.date))
      )
    );
  }

  async function addExpense(exp) {
    const db = await openDB();
    const expense = normalizeExpense(exp);

    await txPromise(
      db,
      [STORE_EXPENSES, STORE_SYNC_QUEUE],
      "readwrite",
      (tx, set) => {
        tx.objectStore(STORE_EXPENSES).put({
          ...expense,
          syncStatus: "pending_create",
          updatedAt: Date.now()
        });

        tx.objectStore(STORE_SYNC_QUEUE).add({
          type: "create",
          expenseId: expense.id,
          payload: {
            title: expense.name,
            amount: expense.amount,
            type: expense.type,
            category: expense.category,
            date: expense.date
          },
          createdAt: Date.now()
        });

        set(expense);
      }
    );

    return expense;
  }

  async function updateExpense(id, changes) {
    const db = await openDB();
    id = String(id);

    return txPromise(
      db,
      [STORE_EXPENSES, STORE_SYNC_QUEUE],
      "readwrite",
      (tx, set) => {
        const store = tx.objectStore(STORE_EXPENSES);
        const request = store.get(id);

        request.onsuccess = () => {
          const existing = request.result;

          if (!existing) {
            set(null);
            return;
          }

          const pendingCreate = existing.syncStatus === "pending_create";

          const updated = normalizeExpense({
            ...existing,
            ...changes,
            id
          });

          updated.syncStatus = pendingCreate
            ? "pending_create"
            : "pending_update";

          updated.updatedAt = Date.now();
          store.put(updated);

          const queue = tx.objectStore(STORE_SYNC_QUEUE);
          const all = queue.getAll();

          all.onsuccess = () => {
            const items = all.result || [];

            items
              .filter(item =>
                item.expenseId === id && item.type === "update"
              )
              .forEach(item => queue.delete(item.opId));

            const payload = {
              title: updated.name,
              amount: updated.amount,
              type: updated.type,
              category: updated.category,
              date: updated.date
            };

            if (pendingCreate) {
              const createOp = items.find(item =>
                item.expenseId === id && item.type === "create"
              );

              if (createOp) {
                createOp.payload = payload;
                queue.put(createOp);
              } else {
                queue.add({
                  type: "create",
                  expenseId: id,
                  payload,
                  createdAt: Date.now()
                });
              }
            } else {
              queue.add({
                type: "update",
                expenseId: id,
                payload,
                createdAt: Date.now()
              });
            }

            set(updated);
          };
        };
      }
    );
  }

  async function deleteExpense(id) {
    const db = await openDB();
    id = String(id);

    return txPromise(
      db,
      [STORE_EXPENSES, STORE_SYNC_QUEUE],
      "readwrite",
      (tx, set) => {
        const store = tx.objectStore(STORE_EXPENSES);
        const request = store.get(id);

        request.onsuccess = () => {
          const existing = request.result;
          store.delete(id);

          const queue = tx.objectStore(STORE_SYNC_QUEUE);
          const all = queue.getAll();

          all.onsuccess = () => {
            const items = all.result || [];

            if (existing && existing.syncStatus === "pending_create") {
              items
                .filter(item => item.expenseId === id)
                .forEach(item => queue.delete(item.opId));
            } else {
              const alreadyQueued = items.some(item =>
                item.type === "delete" && item.expenseId === id
              );

              if (!alreadyQueued) {
                queue.add({
                  type: "delete",
                  expenseId: id,
                  payload: null,
                  createdAt: Date.now()
                });
              }
            }

            set(true);
          };
        };
      }
    );
  }

  // Compatibility functions used by script.js

  async function saveLocalExpenseCreate(exp) {
    return addExpense(exp);
  }

  async function saveLocalExpenseUpdate(id, changes) {
    return updateExpense(id, changes);
  }

  async function saveLocalExpenseDelete(id) {
    return deleteExpense(id);
  }

  async function applyDirectServerSave(exp) {
    const db = await openDB();

    const expense = normalizeExpense(exp);
    const id = expense.id;

    await txPromise(
      db,
      [STORE_EXPENSES, STORE_SYNC_QUEUE],
      "readwrite",
      (tx, set) => {
        tx.objectStore(STORE_EXPENSES).put({
          ...expense,
          serverId: id,
          syncStatus: "synced",
          updatedAt: Date.now()
        });

        const queue = tx.objectStore(STORE_SYNC_QUEUE);
        const request = queue.getAll();

        request.onsuccess = () => {
          (request.result || [])
            .filter(item => item.expenseId === id)
            .forEach(item => queue.delete(item.opId));

          set(expense);
        };
      }
    );

    return expense;
  }

  async function applyDirectServerDelete(id) {
    const db = await openDB();
    id = String(id);

    await txPromise(
      db,
      [STORE_EXPENSES, STORE_SYNC_QUEUE],
      "readwrite",
      (tx, set) => {
        tx.objectStore(STORE_EXPENSES).delete(id);

        const queue = tx.objectStore(STORE_SYNC_QUEUE);
        const request = queue.getAll();

        request.onsuccess = () => {
          (request.result || [])
            .filter(item => item.expenseId === id)
            .forEach(item => queue.delete(item.opId));

          set(true);
        };
      }
    );
  }

  async function getPendingCount() {
    const db = await openDB();

    return txPromise(db, STORE_SYNC_QUEUE, "readonly", (tx, set) => {
      const request = tx.objectStore(STORE_SYNC_QUEUE).count();
      request.onsuccess = () => set(request.result || 0);
    });
  }

  async function syncQueueWithServer(apiBase) {
    const db = await openDB();

    const ops = await txPromise(
      db,
      STORE_SYNC_QUEUE,
      "readonly",
      (tx, set) => {
        const request = tx.objectStore(STORE_SYNC_QUEUE).getAll();
        request.onsuccess = () => set(request.result || []);
      }
    );

    ops.sort((a, b) => a.opId - b.opId);

    let syncedCount = 0;

    for (const op of ops) {
      try {
        let response;

        if (op.type === "create") {
          response = await fetch(apiBase, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(op.payload)
          });
        } else if (op.type === "update") {
          response = await fetch(
            `${apiBase}/${encodeURIComponent(op.expenseId)}`,
            {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(op.payload)
            }
          );
        } else if (op.type === "delete") {
          response = await fetch(
            `${apiBase}/${encodeURIComponent(op.expenseId)}`,
            { method: "DELETE" }
          );
        }

        if (!response || !response.ok) {
          throw new Error("Sync failed: " + (response?.status || "unknown"));
        }

        let result = {};
        if (op.type !== "delete") {
          result = await response.json();
        }

        await txPromise(
          db,
          [STORE_EXPENSES, STORE_SYNC_QUEUE],
          "readwrite",
          (tx, set) => {
            const queue = tx.objectStore(STORE_SYNC_QUEUE);
            queue.delete(op.opId);

            if (op.type !== "delete") {
              const store = tx.objectStore(STORE_EXPENSES);
              const request = store.get(op.expenseId);

              request.onsuccess = () => {
                const record = request.result;

                if (record) {
                  const serverRecord =
                    result.expense || result.transaction || result;

                  if (op.type === "create" && (serverRecord._id || serverRecord.id)) {
                    record.serverId = String(serverRecord._id || serverRecord.id);
                  }

                  record.syncStatus = "synced";
                  record.updatedAt = Date.now();
                  store.put(record);
                }

                set();
              };
            } else {
              set();
            }
          }
        );

        syncedCount++;
      } catch (error) {
        console.error("Sync error:", error);
        break;
      }
    }

    return { syncedCount };
  }

  async function replaceSyncedExpensesFromServer(serverExpenses) {
    const db = await openDB();

    await txPromise(
      db,
      [STORE_EXPENSES, STORE_SYNC_QUEUE],
      "readwrite",
      (tx, set) => {
        const expenseStore = tx.objectStore(STORE_EXPENSES);
        const queueStore = tx.objectStore(STORE_SYNC_QUEUE);

        const queueRequest = queueStore.getAll();

        queueRequest.onsuccess = () => {
          const pendingIds = new Set(
            (queueRequest.result || []).map(item => item.expenseId)
          );

          const allRequest = expenseStore.getAll();

          allRequest.onsuccess = () => {
            const local = allRequest.result || [];

            local.forEach(record => {
              if (
                record.syncStatus === "synced" &&
                !pendingIds.has(record.id)
              ) {
                const exists = serverExpenses.some(server =>
                  String(server._id || server.id) ===
                  String(record.serverId || record.id)
                );

                if (!exists) expenseStore.delete(record.id);
              }
            });

            serverExpenses.forEach(server => {
              const serverId = String(server._id || server.id);

              const existingLocal = local.find(record =>
                String(record.serverId || record.id) === serverId
              );

              if (existingLocal && pendingIds.has(existingLocal.id)) {
                return;
              }

              const normalized = {
                id: existingLocal ? existingLocal.id : serverId,
                serverId,
                name: server.name || server.title || "",
                amount: Number(server.amount),
                type: server.type || "expense",
                category: server.category || "Other",
                date: String(server.date || "").slice(0, 10),
                syncStatus: "synced",
                updatedAt: Date.now()
              };

              expenseStore.put(normalized);
            });

            set();
          };
        };
      }
    );
  }

  // Budget helpers

  async function getAllBudgets() {
    try {
      const raw = global.localStorage.getItem("budgets");
      return raw ? JSON.parse(raw) : {};
    } catch (error) {
      return {};
    }
  }

  async function saveBudget(key, value) {
    try {
      let budgets = await getAllBudgets();

      if (arguments.length === 1 && typeof key === "object") {
        budgets = key;
      } else {
        budgets[key] = value;
      }

      global.localStorage.setItem("budgets", JSON.stringify(budgets));
      return budgets;
    } catch (error) {
      console.error("Budget save failed:", error);
      throw error;
    }
  }

  // Public API

  const api = {
    init: openDB,
    getAllExpenses,
    getAllBudgets,
    saveBudget,
    getPendingCount,
    addExpense,
    updateExpense,
    deleteExpense,
    saveLocalExpenseCreate,
    saveLocalExpenseUpdate,
    saveLocalExpenseDelete,
    applyDirectServerSave,
    applyDirectServerDelete,
    syncQueueWithServer,
    replaceSyncedExpensesFromServer
  };

  global.OfflineDB = api;
  global.ExpenseOfflineDB = api;

})(window);
