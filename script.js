
"use strict";

const API_URL = "http://localhost:5000/api/expenses";

const $ = id => document.getElementById(id);

const el = {
    form: $("transactionForm"),
    formCard: $("transactionFormCard"),
    heading: $("formHeading"),
    subheading: $("formSubheading"),
    editBadge: $("editModeBadge"),
    submit: $("submitTxnBtn"),
    cancel: $("cancelEditBtn"),
    type: $("txnType"),
    name: $("txnName"),
    amount: $("txnAmount"),
    category: $("txnCategory"),
    date: $("txnDate"),
    list: $("transactionList"),
    budgetInput: $("budgetInput"),
    budgetBtn: $("budgetBtn"),
    search: $("searchInput"),
    categoryFilter: $("categoryFilter"),
    monthFilter: $("monthFilter"),
    sortFilter: $("sortFilter"),
    reset: $("resetFiltersBtn"),
    historyCount: $("historyCountText"),
    categorySummary: $("categorySummary"),
    categoryCount: $("categoryCountBadge"),
    monthLabel: $("activeMonthLabel"),
    connection: $("connectionStatus"),
    connectionBanner: $("connectionBanner"),
    connectionBannerText: $("connectionBannerText"),
    retry: $("retryConnectionBtn"),
    sync: $("syncNowBtn"),
    balance: $("balance"),
    balanceCard: $("balance")?.closest(".kpi-card"),
    balanceBadge: $("balanceBadge"),
    income: $("totalIncome"),
    expense: $("totalExpense"),
    incomeCount: $("incomeCountText"),
    expenseCount: $("expenseCountText"),
    budgetDisplay: $("budgetDisplay"),
    budgetUsage: $("budgetUsageSummary"),
    budgetPercent: $("budgetPercentBadge"),
    progressTrack: $("budgetProgressTrack"),
    progressBar: $("budgetProgressBar"),
    spentLabel: $("budgetSpentLabel"),
    budgetStatus: $("budgetStatusText"),
    deleteModal: $("deleteModal"),
    deleteName: $("deleteItemName"),
    cancelDelete: $("cancelDeleteBtn"),
    confirmDelete: $("confirmDeleteBtn"),
    toast: $("toastContainer"),
    categoryCanvas: $("categoryChart"),
    trendCanvas: $("trendChart"),
    categoryEmpty: $("categoryChartEmpty"),
    trendEmpty: $("trendChartEmpty"),
    theme: $("themeToggleBtn"),
    install: $("installAppBtn"),
    exportCSV: $("exportCSVBtn"),
    exportPDF: $("exportPDFBtn")
};

let transactions = [];
let budgets = {};
let editingId = null;
let deletingId = null;
let categoryChart = null;
let trendChart = null;
let syncing = false;
let installPrompt = null;

const DB = window.ExpenseOfflineDB;

const today = () => {
    const d = new Date();
    return [
        d.getFullYear(),
        String(d.getMonth() + 1).padStart(2, "0"),
        String(d.getDate()).padStart(2, "0")
    ].join("-");
};

const monthNow = () => today().slice(0, 7);

const money = value =>
    "₹" + (Number(value) || 0).toLocaleString("en-IN", {
        maximumFractionDigits: 2
    });

const monthName = value => {
    const [year, month] = value.split("-").map(Number);
    return new Date(year, month - 1, 1).toLocaleDateString("en-IN", {
        month: "long",
        year: "numeric"
    });
};

function toast(message, type = "info") {
    const node = document.createElement("div");
    node.className = `toast toast-${type}`;
    node.textContent = message;
    el.toast.appendChild(node);

    setTimeout(() => {
        node.remove();
    }, 3500);
}

function normalize(tx) {
    return {
        ...tx,
        id: String(tx.id || tx._id),
        name: String(tx.name || tx.title || ""),
        amount: Number(tx.amount) || 0,
        type: tx.type || "expense",
        category: tx.category || "Other",
        date: String(tx.date || today()).slice(0, 10)
    };
}

function setConnection(state, pending = 0) {
    const statusText = el.connection.querySelector(".status-text");

    el.connection.classList.remove(
        "status-loading",
        "status-connected",
        "status-offline",
        "status-pending"
    );

    if (state === "connected" && pending === 0) {
        el.connection.classList.add("status-connected");
        statusText.textContent = "Online & Synced";
        el.connectionBanner.classList.add("hidden");
        el.sync.classList.add("hidden");
    } else if (state === "offline") {
        el.connection.classList.add("status-offline");
        statusText.textContent = "Offline Mode";
        el.connectionBannerText.textContent =
            "Working offline. Your changes are saved locally.";
        el.connectionBanner.classList.remove("hidden");
        el.sync.classList.remove("hidden");
    } else if (pending > 0) {
        el.connection.classList.add("status-pending");
        statusText.textContent = `Pending Sync (${pending})`;
        el.connectionBannerText.textContent =
            `${pending} change(s) waiting to sync.`;
        el.connectionBanner.classList.remove("hidden");
        el.sync.classList.remove("hidden");
    } else {
        el.connection.classList.add("status-loading");
        statusText.textContent = "Connecting...";
    }
}

async function refreshLocal() {
    transactions = (await DB.getAllExpenses()).map(normalize);
    budgets = await DB.getAllBudgets();
    populateMonths();
    updateDashboard();
}

async function syncAndRefresh(showMessage = false) {
    if (syncing) return;
    syncing = true;

    try {
        await refreshLocal();

        if (!navigator.onLine) {
            setConnection("offline");
            return;
        }

        setConnection("loading");

        const syncResult = await DB.syncQueueWithServer(API_URL);

        const response = await fetch(API_URL);

        if (!response.ok) {
            throw new Error("Server fetch failed");
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
            throw new Error("Invalid server response");
        }

        await DB.replaceSyncedExpensesFromServer(data);
        await refreshLocal();

        const pending = await DB.getPendingCount();
        setConnection(pending ? "pending" : "connected", pending);

        if (showMessage || syncResult.syncedCount > 0) {
            toast("Data sync complete!", "success");
        }
    } catch (error) {
        console.error("Sync error:", error);
        await refreshLocal();
        setConnection("offline");

        if (showMessage) {
            toast("Server unavailable. Data remains saved locally.", "warning");
        }
    } finally {
        syncing = false;
    }
}

function populateMonths() {
    const selected = el.monthFilter.value;
    const months = [...new Set(
        transactions.map(t => t.date.slice(0, 7))
    )].sort().reverse();

    el.monthFilter.innerHTML = `
        <option value="all">All Months</option>
        <option value="current">Current Month</option>
    `;

    months.forEach(month => {
        if (month === monthNow()) return;

        const option = document.createElement("option");
        option.value = month;
        option.textContent = monthName(month);
        el.monthFilter.appendChild(option);
    });

    if ([...el.monthFilter.options].some(o => o.value === selected)) {
        el.monthFilter.value = selected;
    }
}

function updateDashboard() {
    const month = monthNow();
    const current = transactions.filter(t => t.date.startsWith(month));

    const incomes = current.filter(t => t.type === "income");
    const expenses = current.filter(t => t.type === "expense");

    const totalIncome = incomes.reduce((s, t) => s + t.amount, 0);
    const totalExpense = expenses.reduce((s, t) => s + t.amount, 0);
    const budget = Number(budgets[month]) || 0;
    const balance = totalIncome - totalExpense;

    el.monthLabel.textContent = monthName(month);
    el.balance.textContent = money(balance);
    el.income.textContent = money(totalIncome);
    el.expense.textContent = money(totalExpense);
    el.budgetDisplay.textContent = money(budget);

    el.incomeCount.textContent = `${incomes.length} income entries this month`;
    el.expenseCount.textContent = `${expenses.length} expenses this month`;

    updateBudget(totalExpense, budget);
    renderCategories(expenses);
    renderCharts(current);
    renderTransactions();
}

function updateBudget(spent, budget) {
    const remaining = budget - spent;
    const percent = budget > 0 ? Math.round(spent / budget * 100) : 0;

    el.balanceBadge.className = "badge";
    el.budgetPercent.className = "badge";
    el.progressBar.classList.remove("is-warning", "is-danger");

    el.balanceCard.classList.toggle(
        "is-negative",
        budget > 0 && remaining < 0
    );

    if (budget <= 0) {
        el.balanceBadge.classList.add("badge-neutral");
        el.balanceBadge.textContent = "No budget set";
        el.budgetPercent.classList.add("badge-blue");
        el.budgetPercent.textContent = "0% Used";
        el.budgetUsage.textContent = "Set a monthly target below";
        el.budgetStatus.textContent = "Set a budget to start tracking";
        el.spentLabel.textContent = `Spent: ${money(spent)}`;
        el.progressBar.style.width = "0%";
        el.progressTrack.setAttribute("aria-valuenow", "0");
        return;
    }

    el.progressBar.style.width = `${Math.min(percent, 100)}%`;
    el.progressTrack.setAttribute(
        "aria-valuenow",
        String(Math.min(percent, 100))
    );

    el.spentLabel.textContent = `Spent: ${money(spent)} of ${money(budget)}`;
    el.budgetUsage.textContent = `${percent}% of monthly budget used`;
    el.budgetPercent.textContent = `${percent}% Used`;

    if (percent > 100) {
        el.progressBar.classList.add("is-danger");
        el.balanceBadge.classList.add("badge-danger");
        el.budgetPercent.classList.add("badge-danger");
        el.balanceBadge.textContent = `Over by ${money(-remaining)}`;
        el.budgetStatus.textContent = `Exceeded by ${money(-remaining)}`;
    } else if (percent >= 80) {
        el.progressBar.classList.add("is-warning");
        el.balanceBadge.classList.add("badge-warning");
        el.budgetPercent.classList.add("badge-amber");
        el.balanceBadge.textContent = `${money(remaining)} left`;
        el.budgetStatus.textContent = `${money(remaining)} remaining`;
    } else {
        el.balanceBadge.classList.add("badge-success");
        el.budgetPercent.classList.add("badge-blue");
        el.balanceBadge.textContent = "On Track";
        el.budgetStatus.textContent = `${money(remaining)} remaining`;
    }
}

function renderCategories(items) {
    el.categorySummary.innerHTML = "";

    const totals = {};

    items.forEach(t => {
        totals[t.category] = (totals[t.category] || 0) + t.amount;
    });

    const entries = Object.entries(totals).sort((a, b) => b[1] - a[1]);

    el.categoryCount.textContent = `${entries.length} Categories`;

    if (!entries.length) {
        el.categorySummary.textContent = "No expenses added this month yet.";
        return;
    }

    const total = items.reduce((s, t) => s + t.amount, 0);

    entries.forEach(([name, amount]) => {
        const item = document.createElement("div");
        item.className = "category-item";

        const top = document.createElement("div");
        top.className = "category-item-top";

        const label = document.createElement("span");
        label.textContent = name;

        const value = document.createElement("span");
        value.textContent = money(amount);

        top.append(label, value);

        const track = document.createElement("div");
        track.className = "category-bar-track";

        const fill = document.createElement("div");
        fill.className = "category-bar-fill";
        fill.style.width = `${total ? amount / total * 100 : 0}%`;

        track.appendChild(fill);
        item.append(top, track);
        el.categorySummary.appendChild(item);
    });
}

function renderCharts(items) {
    const expenses = items.filter(t => t.type === "expense");
    const hasData = expenses.length > 0;

    el.categoryEmpty.classList.toggle("hidden", hasData);
    el.trendEmpty.classList.toggle("hidden", items.length > 0);

    if (categoryChart) categoryChart.destroy();
    if (trendChart) trendChart.destroy();

    if (typeof Chart === "undefined") {
        el.categoryEmpty.textContent = "Chart library unavailable.";
        el.trendEmpty.textContent = "Chart library unavailable.";
        el.categoryEmpty.classList.remove("hidden");
        el.trendEmpty.classList.remove("hidden");
        return;
    }

    if (hasData) {
        const totals = {};

        expenses.forEach(t => {
            totals[t.category] = (totals[t.category] || 0) + t.amount;
        });

        categoryChart = new Chart(el.categoryCanvas, {
            type: "doughnut",
            data: {
                labels: Object.keys(totals),
                datasets: [{
                    data: Object.values(totals)
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false
            }
        });
    }

    if (items.length) {
        const daily = {};

        items.forEach(t => {
            daily[t.date] = daily[t.date] || { income: 0, expense: 0 };
            daily[t.date][t.type] += t.amount;
        });

        const dates = Object.keys(daily).sort();

        trendChart = new Chart(el.trendCanvas, {
            type: "bar",
            data: {
                labels: dates,
                datasets: [
                    {
                        label: "Income",
                        data: dates.map(d => daily[d].income)
                    },
                    {
                        label: "Expenses",
                        data: dates.map(d => daily[d].expense)
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false
            }
        });
    }
}

function renderTransactions() {
    el.list.innerHTML = "";

    const search = el.search.value.trim().toLowerCase();
    const category = el.categoryFilter.value;
    const month = el.monthFilter.value;
    const sort = el.sortFilter.value;
    const type = $("typeFilter").value;

    let items = transactions.filter(t => {
        const matchesSearch =
            t.name.toLowerCase().includes(search) ||
            t.category.toLowerCase().includes(search);

        const matchesCategory =
            category === "all" || t.category === category;

        const matchesType =
            type === "all" || t.type === type;

        const matchesMonth =
            month === "all" ||
            (month === "current"
                ? t.date.startsWith(monthNow())
                : t.date.startsWith(month));

        return matchesSearch && matchesCategory && matchesType && matchesMonth;
    });

    items.sort((a, b) => {
        if (sort === "date-asc") return a.date.localeCompare(b.date);
        if (sort === "amount-desc") return b.amount - a.amount;
        if (sort === "amount-asc") return a.amount - b.amount;
        return b.date.localeCompare(a.date);
    });

    el.historyCount.textContent =
        `Showing ${items.length} of ${transactions.length} transactions`;

    if (!items.length) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = 6;
        cell.className = "table-empty-cell";
        cell.textContent = "No matching transactions found.";
        row.appendChild(cell);
        el.list.appendChild(row);
        return;
    }

    items.forEach(t => {
        const row = document.createElement("tr");

        const name = document.createElement("td");
        name.textContent = t.name;

        const type = document.createElement("td");
        type.textContent = t.type === "income" ? "Income" : "Expense";

        const category = document.createElement("td");
        category.textContent = t.category;

        const amount = document.createElement("td");
        amount.className = "text-right";
        amount.textContent = money(t.amount);

        const date = document.createElement("td");
        date.textContent = new Date(t.date + "T00:00:00").toLocaleDateString("en-IN");

        const actions = document.createElement("td");
        actions.className = "text-right";

        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "btn btn-sm btn-outline";
        edit.textContent = "Edit";
        edit.addEventListener("click", () => editTransaction(t));

        const del = document.createElement("button");
        del.type = "button";
        del.className = "btn btn-sm btn-danger";
        del.textContent = "Delete";
        del.addEventListener("click", () => openDelete(t));

        actions.append(edit, del);
        row.append(name, type, category, amount, date, actions);
        el.list.appendChild(row);
    });
}

function resetForm() {
    el.form.reset();
    editingId = null;
    el.type.value = "expense";
    el.date.value = today();

    document.querySelectorAll(".type-btn").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.type === "expense");
    });

    el.formCard.classList.remove("is-editing");
    el.editBadge.classList.add("hidden");
    el.cancel.classList.add("hidden");
    el.heading.textContent = "Add Transaction";
    el.subheading.textContent = "Record income or expense";
    el.submit.textContent = "Add Transaction";
}

function editTransaction(t) {
    editingId = t.id;
    el.name.value = t.name;
    el.amount.value = t.amount;
    el.category.value = t.category;
    el.date.value = t.date;
    el.type.value = t.type;

    document.querySelectorAll(".type-btn").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.type === t.type);
    });

    el.formCard.classList.add("is-editing");
    el.editBadge.classList.remove("hidden");
    el.cancel.classList.remove("hidden");
    el.heading.textContent = "Edit Transaction";
    el.subheading.textContent = `Updating "${t.name}"`;
    el.submit.textContent = "Update Transaction";

    el.formCard.scrollIntoView({ behavior: "smooth", block: "center" });
}

async function saveTransaction(event) {
    event.preventDefault();

    const data = {
        name: el.name.value.trim(),
        amount: Number(el.amount.value),
        type: el.type.value,
        category: el.category.value,
        date: el.date.value
    };

    if (
        !data.name ||
        !Number.isFinite(data.amount) ||
        data.amount <= 0 ||
        !data.category ||
        !data.date
    ) {
        toast("Please enter valid transaction details.", "warning");
        return;
    }

    el.submit.disabled = true;

    try {
        if (!navigator.onLine || (editingId && editingId.startsWith("local-"))) {
            if (editingId) {
                await DB.saveLocalExpenseUpdate(editingId, data);
            } else {
                await DB.saveLocalExpenseCreate(data);
            }

            resetForm();
            await refreshLocal();
            toast("Transaction saved locally.", "success");

            if (navigator.onLine) {
                await syncAndRefresh(false);
            } else {
                setConnection("offline");
            }
            return;
        }

        const url = editingId
            ? `${API_URL}/${encodeURIComponent(editingId)}`
            : API_URL;

        const response = await fetch(url, {
            method: editingId ? "PUT" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data)
        });

        if (!response.ok) {
            throw new Error("Server save failed");
        }

        const result = await response.json();
        await DB.applyDirectServerSave(result);

        resetForm();
        await syncAndRefresh(false);
        toast("Transaction saved successfully!", "success");

    } catch (error) {
        console.error(error);

        if (editingId) {
            await DB.saveLocalExpenseUpdate(editingId, data);
        } else {
            await DB.saveLocalExpenseCreate(data);
        }

        resetForm();
        await refreshLocal();
        setConnection("offline");
        toast("Saved locally. It will sync when possible.", "warning");
    } finally {
        el.submit.disabled = false;
    }
}

function openDelete(t) {
    deletingId = t.id;
    el.deleteName.textContent = t.name;
    el.deleteModal.classList.remove("hidden");
}

function closeDelete() {
    deletingId = null;
    el.deleteModal.classList.add("hidden");
}

async function deleteTransaction() {
    if (!deletingId) return;

    const id = deletingId;
    closeDelete();

    try {
        if (!navigator.onLine || id.startsWith("local-")) {
            await DB.saveLocalExpenseDelete(id);
            await refreshLocal();
            toast("Transaction deleted locally.", "success");

            if (navigator.onLine) await syncAndRefresh(false);
            else setConnection("offline");

            return;
        }

        const response = await fetch(
            `${API_URL}/${encodeURIComponent(id)}`,
            { method: "DELETE" }
        );

        if (!response.ok) throw new Error("Delete failed");

        await DB.applyDirectServerDelete(id);
        await syncAndRefresh(false);
        toast("Transaction deleted.", "success");

    } catch (error) {
        console.error(error);
        await DB.saveLocalExpenseDelete(id);
        await refreshLocal();
        setConnection("offline");
        toast("Deleted locally. Sync will retry later.", "warning");
    }
}

async function saveBudget() {
    const amount = Number(el.budgetInput.value);

    if (!Number.isFinite(amount) || amount <= 0) {
        toast("Enter a valid budget amount.", "warning");
        return;
    }

    await DB.saveBudget(monthNow(), amount);
    budgets[monthNow()] = amount;
    el.budgetInput.value = "";
    updateDashboard();
    toast("Monthly budget saved!", "success");
}

function exportCSV() {
    const headers = ["Name", "Type", "Category", "Amount", "Date"];
    const rows = transactions.map(t => [
        t.name, t.type, t.category, t.amount, t.date
    ]);

    const csv = [headers, ...rows]
        .map(row => row.map(v =>
            `"${String(v).replace(/"/g, '""')}"`
        ).join(","))
        .join("\n");

    const blob = new Blob(["\uFEFF" + csv], {
        type: "text/csv;charset=utf-8;"
    });

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "smart-expense-tracker.csv";
    a.click();
    URL.revokeObjectURL(url);
}

function exportPDF() {
    window.print();
}

// Event listeners
el.form.addEventListener("submit", saveTransaction);
el.cancel.addEventListener("click", resetForm);
el.budgetBtn.addEventListener("click", saveBudget);
el.retry.addEventListener("click", () => syncAndRefresh(true));
el.sync.addEventListener("click", () => syncAndRefresh(true));
el.cancelDelete.addEventListener("click", closeDelete);
el.confirmDelete.addEventListener("click", deleteTransaction);

el.deleteModal.addEventListener("click", event => {
    if (event.target === el.deleteModal) closeDelete();
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape") closeDelete();
});

[el.search, el.categoryFilter, el.monthFilter, el.sortFilter, $("typeFilter")]
    .forEach(input => input.addEventListener("input", renderTransactions));

el.reset.addEventListener("click", () => {
    el.search.value = "";
    el.categoryFilter.value = "all";
    el.monthFilter.value = "all";
    el.sortFilter.value = "date-desc";
    $("typeFilter").value = "all";
    renderTransactions();
});

document.querySelectorAll(".type-btn").forEach(btn => {
    btn.addEventListener("click", () => {
        el.type.value = btn.dataset.type;

        document.querySelectorAll(".type-btn").forEach(other => {
            other.classList.toggle("active", other === btn);
        });
    });
});

el.budgetInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
        event.preventDefault();
        saveBudget();
    }
});

window.addEventListener("online", () => syncAndRefresh(true));
window.addEventListener("offline", () => {
    setConnection("offline");
});

el.theme.addEventListener("click", () => {
    const dark = document.documentElement.dataset.theme !== "dark";
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("expense-theme", dark ? "dark" : "light");
});

const savedTheme = localStorage.getItem("expense-theme");
if (savedTheme) {
    document.documentElement.dataset.theme = savedTheme;
}

el.exportCSV.addEventListener("click", exportCSV);
el.exportPDF.addEventListener("click", exportPDF);

window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    installPrompt = event;
    el.install.classList.remove("hidden");
});

el.install.addEventListener("click", async () => {
    if (!installPrompt) return;

    installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt = null;
    el.install.classList.add("hidden");
});

async function registerServiceWorker() {
    if ("serviceWorker" in navigator) {
        try {
            await navigator.serviceWorker.register("./sw.js");
        } catch (error) {
            console.warn("Service worker registration:", error);
        }
    }
}

async function initApp() {
    try {
        if (!DB) {
            throw new Error("offline-db.js did not load");
        }

        el.date.value = today();
        await registerServiceWorker();
        await DB.init();
        await refreshLocal();
        await syncAndRefresh(false);

        document.getElementById("loadingOverlay")?.classList.add("hidden");

    } catch (error) {
        console.error("App initialization failed:", error);
        toast("App initialization failed. Check Console.", "warning");
        document.getElementById("loadingOverlay")?.classList.add("hidden");
    }
}

initApp();
