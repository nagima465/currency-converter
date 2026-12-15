"use strict";

// ====== Настройки ======
const API_URL = "https://open.er-api.com/v6/latest/";
const POPULAR = ["USD", "EUR", "KGS", "RUB", "KZT", "CNY", "GBP", "TRY", "AED", "JPY"];
const HISTORY_KEY = "rose-rates-history";
const HISTORY_LIMIT = 8;
const REQUEST_TIMEOUT = 10000; // таймаут запроса: 10 секунд

// Запасные курсы (к USD) на случай, если сеть недоступна. Приблизительные.
const FALLBACK_RATES = {
  USD: 1, EUR: 0.92, KGS: 87.5, RUB: 90, KZT: 480, CNY: 7.2,
  GBP: 0.79, TRY: 32, AED: 3.67, JPY: 150,
};

// Флаги для частых валют
const FLAGS = {
  USD: "🇺🇸", EUR: "🇪🇺", KGS: "🇰🇬", RUB: "🇷🇺", KZT: "🇰🇿", CNY: "🇨🇳",
  GBP: "🇬🇧", TRY: "🇹🇷", AED: "🇦🇪", JPY: "🇯🇵", UZS: "🇺🇿", KRW: "🇰🇷",
  INR: "🇮🇳", CAD: "🇨🇦", AUD: "🇦🇺", CHF: "🇨🇭", PLN: "🇵🇱", UAH: "🇺🇦",
};

// ====== Элементы страницы ======
const amountInput = document.getElementById("amount");
const amountError = document.getElementById("amountError");
const fromSelect = document.getElementById("fromCurrency");
const toSelect = document.getElementById("toCurrency");
const swapBtn = document.getElementById("swapBtn");
const convertBtn = document.getElementById("convertBtn");
const statusBox = document.getElementById("status");
const resultBox = document.getElementById("result");
const resultFrom = document.getElementById("resultFrom");
const resultTo = document.getElementById("resultTo");
const resultRate = document.getElementById("resultRate");
const updatedEl = document.getElementById("updated");
const popularList = document.getElementById("popularList");
const historyList = document.getElementById("historyList");
const historyEmpty = document.getElementById("historyEmpty");
const clearHistoryBtn = document.getElementById("clearHistory");
const apiStatusEl = document.getElementById("apiStatus");
const copyBtn = document.getElementById("copyBtn");

// Кэш курсов: { USD: { rates, updated }, ... }
const cache = {};
// Запоминаем недавние ошибки, чтобы не ждать таймаут дважды подряд
const recentFails = {};

// ====== Вспомогательные функции ======
const currencyNames = new Intl.DisplayNames(["ru"], { type: "currency" });

function currencyLabel(code) {
  const flag = FLAGS[code] || "💱";
  let name = code;
  try {
    name = currencyNames.of(code) || code;
  } catch (e) {
    name = code;
  }
  return `${flag} ${code} — ${name}`;
}

function formatMoney(value, code) {
  const digits = value >= 1 ? 2 : 6;
  return `${value.toLocaleString("ru-RU", { maximumFractionDigits: digits })} ${code}`;
}

// Проверяем сумму: строка -> число (Boolean/typeof из лекции)
function parseAmount(raw) {
  const text = String(raw).trim().replace(/\s/g, "").replace(",", ".");
  if (!text) return { ok: false, message: "Введите сумму" };

  const value = Number(text);
  if (typeof value !== "number" || Number.isNaN(value)) {
    return { ok: false, message: "Сумма должна быть числом" };
  }
  if (value <= 0) return { ok: false, message: "Сумма должна быть больше нуля" };
  if (!Number.isFinite(value)) return { ok: false, message: "Слишком большое число" };
  return { ok: true, value };
}

function showStatus(message, isError = false) {
  statusBox.textContent = message;
  statusBox.classList.toggle("error", isError);
  statusBox.hidden = !message;
}

// ====== Работа с API ======
// Показываем статус API в карточке
function showApiStatus(connected) {
  apiStatusEl.textContent = connected ? "API connected" : "API unavailable";
  apiStatusEl.classList.toggle("ok", connected);
  apiStatusEl.classList.toggle("bad", !connected);
}

// Запрос с таймаутом 10 секунд (AbortController)
async function fetchWithTimeout(url, ms = REQUEST_TIMEOUT) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// Понятное сообщение об ошибке для пользователя
function getErrorMessage(error) {
  if (error.name === "AbortError") return "API не отвечает (прошло 10 секунд).";
  if (error.code === "TOO_MANY") return "Слишком много запросов. Подождите минуту.";
  if (error.code === "EMPTY") return "API вернул пустой результат.";
  if (!navigator.onLine) return "Нет интернета. Проверьте подключение.";
  return "Не удалось получить курсы (" + error.message + ").";
}

async function getRates(base) {
  if (cache[base]) return cache[base];

  const response = await fetchWithTimeout(API_URL + base);
  if (response.status === 429) {
    const err = new Error("429");
    err.code = "TOO_MANY";
    throw err;
  }
  if (!response.ok) throw new Error("ошибка " + response.status);

  const data = await response.json();
  if (data.result !== "success" || !data.rates || Object.keys(data.rates).length === 0) {
    const err = new Error("empty");
    err.code = "EMPTY";
    throw err;
  }

  cache[base] = {
    rates: data.rates,
    updated: data.time_last_update_utc || "",
    live: true,
  };
  return cache[base];
}

// Если API недоступен — используем запасные курсы
function getFallback(base, message) {
  const baseRate = FALLBACK_RATES[base];
  const rates = {};
  for (const code in FALLBACK_RATES) {
    rates[code] = FALLBACK_RATES[code] / baseRate;
  }
  return { rates, updated: "", live: false, message };
}

async function loadRates(base) {
  const fail = recentFails[base];
  if (fail && Date.now() - fail.time < 15000) {
    showApiStatus(false);
    return getFallback(base, fail.message);
  }
  try {
    const data = await getRates(base);
    showApiStatus(true);
    return data;
  } catch (error) {
    console.warn("API error:", error);
    showApiStatus(false);
    const message = getErrorMessage(error);
    recentFails[base] = { time: Date.now(), message };
    return getFallback(base, message);
  }
}

// ====== Выпадающие списки ======
function fillSelects(codes) {
  const popular = POPULAR.filter((c) => codes.includes(c));
  const others = codes.filter((c) => !POPULAR.includes(c)).sort();
  const sorted = [...popular, ...others];

  const html = sorted
    .map((code) => `<option value="${code}">${currencyLabel(code)}</option>`)
    .join("");

  fromSelect.innerHTML = html;
  toSelect.innerHTML = html;
  fromSelect.value = "USD";
  toSelect.value = codes.includes("KGS") ? "KGS" : sorted[1];
}

// ====== Конвертация ======
async function convert() {
  const parsed = parseAmount(amountInput.value);
  amountInput.classList.toggle("invalid", !parsed.ok);
  amountError.hidden = parsed.ok;
  if (!parsed.ok) {
    amountError.textContent = parsed.message;
    resultBox.hidden = true;
    return;
  }

  const from = fromSelect.value;
  const to = toSelect.value;

  convertBtn.disabled = true;
  convertBtn.textContent = "Считаю...";
  showStatus("Загружаю актуальные курсы ✨");

  const data = await loadRates(from);
  convertBtn.disabled = false;
  convertBtn.textContent = "Конвертировать";

  if (data.live) {
    showStatus("");
  } else {
    showStatus(data.message + " Показаны примерные запасные курсы.", true);
  }

  const rate = data.rates[to];
  if (!rate) {
    showStatus("Для этой пары валют курс не найден.", true);
    resultBox.hidden = true;
    return;
  }

  const total = parsed.value * rate;
  resultFrom.textContent = formatMoney(parsed.value, from) + " =";
  resultTo.textContent = formatMoney(total, to);
  resultRate.textContent = `1 ${from} = ${rate.toLocaleString("ru-RU", { maximumFractionDigits: 6 })} ${to}`;
  resultBox.hidden = false;

  updatedEl.textContent = data.updated ? "Курсы обновлены: " + data.updated : "";

  saveHistory({ amount: parsed.value, from, to, total, time: Date.now() });
  renderHistory();
  renderPopular(from, data);
}

// ====== Популярные курсы ======
function renderPopular(base, data) {
  popularList.innerHTML = "";
  POPULAR.filter((code) => code !== base && data.rates[code]).forEach((code) => {
    const li = document.createElement("li");
    li.innerHTML = `<span class="code">${FLAGS[code] || "💱"} ${code}</span>
                    <span class="value">${data.rates[code].toLocaleString("ru-RU", { maximumFractionDigits: 4 })}</span>`;
    li.addEventListener("click", () => {
      toSelect.value = code;
      convert();
    });
    popularList.appendChild(li);
  });
}

// ====== История ======
function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
  } catch (e) {
    return [];
  }
}

function saveHistory(entry) {
  const list = loadHistory();
  list.unshift(entry);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, HISTORY_LIMIT)));
  } catch (e) {
    /* localStorage недоступен — не страшно */
  }
}

function renderHistory() {
  const list = loadHistory();
  historyList.innerHTML = "";
  historyEmpty.hidden = list.length > 0;

  list.forEach((item) => {
    const li = document.createElement("li");
    const time = new Date(item.time).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
    li.innerHTML = `<span>${formatMoney(item.amount, item.from)} → ${formatMoney(item.total, item.to)}</span>
                    <span class="time">${time}</span>`;
    historyList.appendChild(li);
  });
}

// ====== События ======
convertBtn.addEventListener("click", convert);

amountInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") convert();
});

swapBtn.addEventListener("click", () => {
  const temp = fromSelect.value;
  fromSelect.value = toSelect.value;
  toSelect.value = temp;
  convert();
});

fromSelect.addEventListener("change", convert);
toSelect.addEventListener("change", convert);

clearHistoryBtn.addEventListener("click", () => {
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch (e) {
    /* игнорируем */
  }
  renderHistory();
});

// Копирование результата в буфер обмена
async function handleCopy() {
  const text = resultFrom.textContent + " " + resultTo.textContent;
  try {
    await navigator.clipboard.writeText(text);
    copyBtn.textContent = "Скопировано ✓";
  } catch (e) {
    copyBtn.textContent = "Не удалось скопировать";
  }
  setTimeout(() => { copyBtn.textContent = "Скопировать результат"; }, 1800);
}

copyBtn.addEventListener("click", handleCopy);

// ====== Запуск ======
async function init() {
  renderHistory();
  const data = await loadRates("USD");
  fillSelects(Object.keys(data.rates));
  await convert();
}

init();
"use strict";

// ====== Настройки ======
const API_URL = "https://open.er-api.com/v6/latest/";
const POPULAR = ["USD", "EUR", "KGS", "RUB", "KZT", "CNY", "GBP", "TRY", "AED", "JPY"];
const HISTORY_KEY = "rose-rates-history";
const HISTORY_LIMIT = 8;
const REQUEST_TIMEOUT = 10000; // таймаут запроса: 10 секунд

// Запасные курсы (к USD) на случай, если сеть недоступна. Приблизительные.
const FALLBACK_RATES = {
  USD: 1, EUR: 0.92, KGS: 87.5, RUB: 90, KZT: 480, CNY: 7.2,
  GBP: 0.79, TRY: 32, AED: 3.67, JPY: 150,
};

// Флаги для частых валют
const FLAGS = {
  USD: "🇺🇸", EUR: "🇪🇺", KGS: "🇰🇬", RUB: "🇷🇺", KZT: "🇰🇿", CNY: "🇨🇳",
  GBP: "🇬🇧", TRY: "🇹🇷", AED: "🇦🇪", JPY: "🇯🇵", UZS: "🇺🇿", KRW: "🇰🇷",
  INR: "🇮🇳", CAD: "🇨🇦", AUD: "🇦🇺", CHF: "🇨🇭", PLN: "🇵🇱", UAH: "🇺🇦",
};

// ====== Элементы страницы ======
const amountInput = document.getElementById("amount");
const amountError = document.getElementById("amountError");
const fromSelect = document.getElementById("fromCurrency");
const toSelect = document.getElementById("toCurrency");
const swapBtn = document.getElementById("swapBtn");
const convertBtn = document.getElementById("convertBtn");
const statusBox = document.getElementById("status");
const resultBox = document.getElementById("result");
const resultFrom = document.getElementById("resultFrom");
const resultTo = document.getElementById("resultTo");
const resultRate = document.getElementById("resultRate");
const updatedEl = document.getElementById("updated");
const popularList = document.getElementById("popularList");
const historyList = document.getElementById("historyList");
const historyEmpty = document.getElementById("historyEmpty");
const clearHistoryBtn = document.getElementById("clearHistory");
const apiStatusEl = document.getElementById("apiStatus");
const copyBtn = document.getElementById("copyBtn");

// Кэш курсов: { USD: { rates, updated }, ... }
const cache = {};
// Запоминаем недавние ошибки, чтобы не ждать таймаут дважды подряд
const recentFails = {};

// ====== Вспомогательные функции ======
const currencyNames = new Intl.DisplayNames(["ru"], { type: "currency" });

function currencyLabel(code) {
  const flag = FLAGS[code] || "💱";
  let name = code;
  try {
    name = currencyNames.of(code) || code;
  } catch (e) {
    name = code;
  }
  return `${flag} ${code} — ${name}`;
}

function formatMoney(value, code) {
  const digits = value >= 1 ? 2 : 6;
  return `${value.toLocaleString("ru-RU", { maximumFractionDigits: digits })} ${code}`;
}

// Проверяем сумму: строка -> число (Boolean/typeof из лекции)
function parseAmount(raw) {
  const text = String(raw).trim().replace(/\s/g, "").replace(",", ".");
  if (!text) return { ok: false, message: "Введите сумму" };

  const value = Number(text);
  if (typeof value !== "number" || Number.isNaN(value)) {
    return { ok: false, message: "Сумма должна быть числом" };
  }
  if (value <= 0) return { ok: false, message: "Сумма должна быть больше нуля" };
  if (!Number.isFinite(value)) return { ok: false, message: "Слишком большое число" };
  return { ok: true, value };
}

function showStatus(message, isError = false) {
  statusBox.textContent = message;
  statusBox.classList.toggle("error", isError);
  statusBox.hidden = !message;
}

// ====== Работа с API ======
// Показываем статус API в карточке
function showApiStatus(connected) {
  apiStatusEl.textContent = connected ? "API connected" : "API unavailable";
  apiStatusEl.classList.toggle("ok", connected);
  apiStatusEl.classList.toggle("bad", !connected);
}

// Запрос с таймаутом 10 секунд (AbortController)
async function fetchWithTimeout(url, ms = REQUEST_TIMEOUT) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// Понятное сообщение об ошибке для пользователя
function getErrorMessage(error) {
  if (error.name === "AbortError") return "API не отвечает (прошло 10 секунд).";
  if (error.code === "TOO_MANY") return "Слишком много запросов. Подождите минуту.";
  if (error.code === "EMPTY") return "API вернул пустой результат.";
  if (!navigator.onLine) return "Нет интернета. Проверьте подключение.";
  return "Не удалось получить курсы (" + error.message + ").";
}

async function getRates(base) {
  if (cache[base]) return cache[base];

  const response = await fetchWithTimeout(API_URL + base);
  if (response.status === 429) {
    const err = new Error("429");
    err.code = "TOO_MANY";
    throw err;
  }
  if (!response.ok) throw new Error("ошибка " + response.status);

  const data = await response.json();
  if (data.result !== "success" || !data.rates || Object.keys(data.rates).length === 0) {
    const err = new Error("empty");
    err.code = "EMPTY";
    throw err;
  }

  cache[base] = {
    rates: data.rates,
    updated: data.time_last_update_utc || "",
    live: true,
  };
  return cache[base];
}

// Если API недоступен — используем запасные курсы
function getFallback(base, message) {
  const baseRate = FALLBACK_RATES[base];
  const rates = {};
  for (const code in FALLBACK_RATES) {
    rates[code] = FALLBACK_RATES[code] / baseRate;
  }
  return { rates, updated: "", live: false, message };
}

async function loadRates(base) {
  const fail = recentFails[base];
  if (fail && Date.now() - fail.time < 15000) {
    showApiStatus(false);
    return getFallback(base, fail.message);
  }
  try {
    const data = await getRates(base);
    showApiStatus(true);
    return data;
  } catch (error) {
    console.warn("API error:", error);
    showApiStatus(false);
    const message = getErrorMessage(error);
    recentFails[base] = { time: Date.now(), message };
    return getFallback(base, message);
  }
}

// ====== Выпадающие списки ======
function fillSelects(codes) {
  const popular = POPULAR.filter((c) => codes.includes(c));
  const others = codes.filter((c) => !POPULAR.includes(c)).sort();
  const sorted = [...popular, ...others];

  const html = sorted
    .map((code) => `<option value="${code}">${currencyLabel(code)}</option>`)
    .join("");

  fromSelect.innerHTML = html;
  toSelect.innerHTML = html;
  fromSelect.value = "USD";
  toSelect.value = codes.includes("KGS") ? "KGS" : sorted[1];
}

// ====== Конвертация ======
async function convert() {
  const parsed = parseAmount(amountInput.value);
  amountInput.classList.toggle("invalid", !parsed.ok);
  amountError.hidden = parsed.ok;
  if (!parsed.ok) {
    amountError.textContent = parsed.message;
    resultBox.hidden = true;
    return;
  }

  const from = fromSelect.value;
  const to = toSelect.value;

  convertBtn.disabled = true;
  convertBtn.textContent = "Считаю...";
  showStatus("Загружаю актуальные курсы ✨");

  const data = await loadRates(from);
  convertBtn.disabled = false;
  convertBtn.textContent = "Конвертировать";

  if (data.live) {
    showStatus("");
  } else {
    showStatus(data.message + " Показаны примерные запасные курсы.", true);
  }

  const rate = data.rates[to];
  if (!rate) {
    showStatus("Для этой пары валют курс не найден.", true);
    resultBox.hidden = true;
    return;
  }

  const total = parsed.value * rate;
  resultFrom.textContent = formatMoney(parsed.value, from) + " =";
  resultTo.textContent = formatMoney(total, to);
  resultRate.textContent = `1 ${from} = ${rate.toLocaleString("ru-RU", { maximumFractionDigits: 6 })} ${to}`;
  resultBox.hidden = false;

  updatedEl.textContent = data.updated ? "Курсы обновлены: " + data.updated : "";

  saveHistory({ amount: parsed.value, from, to, total, time: Date.now() });
  renderHistory();
  renderPopular(from, data);
}

// ====== Популярные курсы ======
function renderPopular(base, data) {
  popularList.innerHTML = "";
  POPULAR.filter((code) => code !== base && data.rates[code]).forEach((code) => {
    const li = document.createElement("li");
    li.innerHTML = `<span class="code">${FLAGS[code] || "💱"} ${code}</span>
                    <span class="value">${data.rates[code].toLocaleString("ru-RU", { maximumFractionDigits: 4 })}</span>`;
    li.addEventListener("click", () => {
      toSelect.value = code;
      convert();
    });
    popularList.appendChild(li);
  });
}

// ====== История ======
function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
  } catch (e) {
    return [];
  }
}

function saveHistory(entry) {
  const list = loadHistory();
  list.unshift(entry);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, HISTORY_LIMIT)));
  } catch (e) {
    /* localStorage недоступен — не страшно */
  }
}

function renderHistory() {
  const list = loadHistory();
  historyList.innerHTML = "";
  historyEmpty.hidden = list.length > 0;

  list.forEach((item) => {
    const li = document.createElement("li");
    const time = new Date(item.time).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
    li.innerHTML = `<span>${formatMoney(item.amount, item.from)} → ${formatMoney(item.total, item.to)}</span>
                    <span class="time">${time}</span>`;
    historyList.appendChild(li);
  });
}

// ====== События ======
convertBtn.addEventListener("click", convert);

amountInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") convert();
});

swapBtn.addEventListener("click", () => {
  const temp = fromSelect.value;
  fromSelect.value = toSelect.value;
  toSelect.value = temp;
  convert();
});

fromSelect.addEventListener("change", convert);
toSelect.addEventListener("change", convert);

clearHistoryBtn.addEventListener("click", () => {
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch (e) {
    /* игнорируем */
  }
  renderHistory();
});

// Копирование результата в буфер обмена
async function handleCopy() {
  const text = resultFrom.textContent + " " + resultTo.textContent;
  try {
    await navigator.clipboard.writeText(text);
    copyBtn.textContent = "Скопировано ✓";
  } catch (e) {
    copyBtn.textContent = "Не удалось скопировать";
  }
  setTimeout(() => { copyBtn.textContent = "Скопировать результат"; }, 1800);
}

copyBtn.addEventListener("click", handleCopy);

// ====== Запуск ======
async function init() {
  renderHistory();
  const data = await loadRates("USD");
  fillSelects(Object.keys(data.rates));
  await convert();
}

init();
