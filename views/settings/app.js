"use strict";

if (!document.documentElement.dataset.theme) {
  const scheme = matchMedia("(prefers-color-scheme: dark)");
  const applyTheme = () => {
    document.documentElement.dataset.theme = scheme.matches ? "dark" : "light";
  };
  applyTheme();
  scheme.addEventListener("change", applyTheme);
}

const bridge = window.AstrBotPluginView || window.AstrBotPluginPage;
const $ = id => document.getElementById(id);
const primaryKey = "decision_ai_provider_id";
const backupKey = "decision_ai_fallback_provider_ids";
const paths = {
  chat: "M21 11a9 9 0 0 1-13 8L3 21l1.5-5A9 9 0 1 1 21 11ZM12 7v8m-4-4h8",
  wave: "M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4",
  users: "M16 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M13 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Zm4-3a3.5 3.5 0 0 1 0 7m1 3a4 4 0 0 1 3 4v2",
  bolt: "M14 2 4 14h7l-1 8 10-12h-7z",
  reply: "M9 5 2 12l7 7v-4c6 0 10 1 13 5-1-8-5-11-13-11z",
  focus: "M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2",
  layers: "m12 3 10 5-10 5L2 8zm-10 9 10 5 10-5M2 16l10 5 10-5",
  mail: "M3 5h18v14H3zM3 6l9 7 9-7",
  settings: "M3 6h4m4 0h10M3 12h10m4 0h4M3 18h3m4 0h11M7 4v4h4V4zm6 6v4h4v-4zm-7 6v4h4v-4z",
  search: "M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM16 16l5 5",
  reset: "M4 10a8 8 0 1 1 1 7M4 4v6h6",
  check: "m4 12 5 5L20 6",
  up: "m6 14 6-6 6 6", down: "m6 10 6 6 6-6",
  plus: "M5 12h14M12 5v14", close: "M6 6l12 12M6 18 18 6",
  grip: "M9 6h.4m5 0h.4M9 12h.4m5 0h.4M9 18h.4m5 0h.4",
  info: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 11v5m0-9v.3",
};

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const path = document.createElementNS(svg.namespaceURI, "path");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  path.setAttribute("d", paths[name]);
  svg.append(path);
  return svg;
}

function button(name, label, action, visible = false) {
  const node = element("button");
  node.type = "button";
  node.title = label;
  node.setAttribute("aria-label", label);
  if (name) node.append(icon(name));
  if (visible) node.append(label);
  node.onclick = action;
  return node;
}

document.querySelectorAll("[data-icon]").forEach(node => node.append(icon(node.dataset.icon)));

let source;
let values;
let sections;
let sectionIndex = 0;
let tabIndex = 0;
let busy = false;
const invalid = new Map();
const dirty = new Set();

function label(key) {
  if (key === "probability_duration") return "概率提升持续时间";
  if (key === primaryKey) return "判断模型";
  if (key === backupKey) return "备用模型";
  return source.schema[key].description
    .replace(/^[^\p{L}\p{N}@【]+/u, "").replace(/^【(新增|模式\d)】/, "").replace(/^私信[：:]\s*/, "");
}

function status(message, error = false) {
  $("status").textContent = message;
  $("status").classList.toggle("error", error);
}

function updateState() {
  $("save").disabled = busy || !source || !dirty.size || invalid.size > 0;
  $("saveLabel").textContent = busy && source ? "处理中…" :
    dirty.size ? "保存并应用 (" + dirty.size + ")" : "保存并应用";
  $("reset").disabled = busy;
  $("editor").disabled = busy || !source;
  $("search").disabled = $("mobile").disabled = busy || !source;
  $("nav").querySelectorAll("button").forEach((node, i) => {
    const groups = Object.values(sections[i].tabs).flat();
    node.classList.toggle("changed", groups.some(g => g.fields.some(k => dirty.has(k) || invalid.has(k))));
    node.disabled = busy;
  });
}

function change(key, value) {
  invalid.delete(key);
  values[key] = value;
  if (JSON.stringify(value) === JSON.stringify(source.values[key])) dirty.delete(key);
  else dirty.add(key);
  status("");
  updateState();
}

function selectControl(options, current, title) {
  const select = element("select");
  select.setAttribute("aria-label", title);
  if (!options.some(([value]) => value === current)) {
    select.add(new Option(current + "（不可用）", current));
  }
  for (const [value, text] of options) select.add(new Option(text, value));
  select.value = current;
  return select;
}

function modelList(card) {
  const names = [values[primaryKey], ...values[backupKey]];
  const choices = source.providers.map(name => [name, name]);
  const list = element("div", "models");
  let dragging = null;
  function commit(index) {
    change(primaryKey, names[0]);
    change(backupKey, names.slice(1));
    const y = window.scrollY;
    render();
    const target = document.querySelectorAll(".model select")[index];
    if (target) target.focus({preventScroll: true});
    window.scrollTo(0, y);
  }
  function move(from, to) {
    if (from === to || from === null) return;
    if (!names[0] && (from === 0 || to === 0)) {
      status("请先选择一个具体的首选模型，再与备用模型交换顺序。", true);
      return;
    }
    names.splice(to, 0, names.splice(from, 1)[0]);
    commit(to);
  }
  const add = button("plus", "添加模型", () => {
    const search = $("modelSearch");
    search.value = "";
    search.oninput = () => {
      const query = search.value.trim().toLowerCase();
      const list = $("candidates");
      list.replaceChildren();
      for (const name of source.providers) {
        if (names.includes(name) || !name.toLowerCase().includes(query)) continue;
        list.append(button("plus", name, () => {
          $("picker").close();
          names.push(name);
          commit(names.length - 1);
        }, true));
      }
      if (!list.children.length) list.append(element("p", "muted", "没有匹配的可用模型"));
    };
    search.oninput();
    $("picker").showModal();
  }, true);
  add.className = "add";
  add.disabled = !source.providers.some(name => !names.includes(name));
  card.querySelector(".card-head").append(add);
  card.append(element("p", "muted", "按顺序调用，首选模型失败或返回空内容时自动切换。"));
  names.forEach((name, index) => {
    const row = element("div", "model");
    const rank = index ? "备用 " + index : "首选";
    const grip = element("span", "grip");
    grip.append(icon("grip"));
    grip.draggable = true;
    grip.title = "拖动排序";
    grip.ondragstart = event => {
      dragging = index;
      event.dataTransfer.setData("text/plain", String(index));
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setDragImage(row, 16, 20);
    };
    grip.ondragend = () => {
      dragging = null;
      for (const item of list.children) item.classList.remove("over");
    };
    row.ondragover = event => {
      if (dragging === null) return;
      event.preventDefault();
      row.classList.toggle("over", dragging !== index);
    };
    row.ondragleave = event => {
      if (!row.contains(event.relatedTarget)) row.classList.remove("over");
    };
    row.ondrop = event => {
      event.preventDefault();
      move(dragging, index);
    };
    const options = choices.filter(([id]) => id === name || !names.includes(id));
    if (!index) options.unshift(["", "跟随会话默认模型"]);
    const select = selectControl(options, name, rank + "模型");
    select.onchange = () => {
      names[index] = select.value;
      commit(index);
    };
    const up = button("up", "上移" + rank, () => move(index, index - 1));
    const down = button("down", "下移" + rank, () => move(index, index + 1));
    const remove = button("close", "移除" + rank, () => {
      names.splice(index, 1);
      commit(Math.min(index, names.length - 1));
    });
    up.disabled = index === 0;
    down.disabled = index === names.length - 1;
    remove.disabled = names.length === 1;
    remove.className = "remove";
    const controls = element("div", "controls");
    controls.append(up, down, remove);
    row.append(grip, element("span", "rank", rank), select, controls);
    list.append(row);
  });
  card.append(list);
  if (names.some(name => name && !source.providers.includes(name))) {
    card.append(element("p", "error", "有模型已不可用，请替换或移除。"));
  }
}

function help(key) {
  $("dialogTitle").textContent = label(key);
  $("helpText").textContent = source.schema[key].hint;
  $("keyName").textContent = key;
  $("details").showModal();
}

const shortHints = {
  initial_probability: "普通群消息进入 AI 判断的概率",
  after_reply_probability: "传统模式下，机器人刚回复后的判断概率",
  probability_duration: "超过这段时间后恢复初始概率",
  enabled_groups: "留空时在所有群聊中启用",
  proactive_enabled_groups: "留空时在所有群聊中启用主动对话",
};
const optionLabels = {append: "追加", override: "覆盖", whitelist: "白名单", blacklist: "黑名单",
  auto: "自动", legacy: "传统", smart: "智能", disabled: "关闭", processed: "处理后", raw: "原始"};

function field(key) {
  const spec = source.schema[key];
  const value = values[key];
  const row = element("div", "field");
  row.dataset.key = key;
  const description = element("div", "description");
  const title = element("label", null, label(key));
  title.htmlFor = "value-" + key;
  description.append(title);
  if (spec.hint) description.append(button("info", "查看" + label(key) + "说明", () => help(key)));
  if (shortHints[key]) description.append(element("p", "muted", shortHints[key]));
  row.append(description);
  const control = element("div", "control");
  let input = element("input");
  if (spec.type === "bool") {
    input.type = "checkbox";
    input.setAttribute("role", "switch");
    input.checked = value;
    input.onchange = () => change(key, input.checked);
  } else if (spec.options || spec._special === "select_provider") {
    const options = spec.options ? spec.options.map(v => [v, optionLabels[v] || v])
      : [["", "跟随会话默认模型"], ...source.providers.map(v => [v, v])];
    input = selectControl(options, value, label(key));
    input.onchange = () => change(key, input.value);
  } else if (spec.type === "int" || spec.type === "float") {
    const percent = key === "initial_probability" || key === "after_reply_probability";
    input.type = "number";
    input.step = spec.type === "int" ? "1" : "any";
    input.value = percent ? Number((value * 100).toFixed(8)) : value;
    let slider;
    if (percent) {
      row.classList.add("percent");
      input.min = 0;
      input.max = 100;
      slider = element("input");
      slider.type = "range";
      slider.min = 0;
      slider.max = 100;
      slider.value = input.value;
      slider.setAttribute("aria-label", label(key) + "滑块");
      slider.oninput = () => {
        input.value = slider.value;
        input.oninput();
      };
      control.append(slider);
    }
    if (invalid.has(key)) input.value = invalid.get(key);
    input.oninput = () => {
      if (!Number.isFinite(input.valueAsNumber) || !input.validity.valid) {
        invalid.set(key, input.value);
        row.classList.add("invalid");
        status(label(key) + (percent ? "需要填写 0 到 100 之间的数值" : "需要填写有效数值"), true);
        updateState();
        return;
      }
      row.classList.remove("invalid");
      if (slider) slider.value = input.value;
      change(key, percent ? input.valueAsNumber / 100 : input.valueAsNumber);
    };
    if (percent || key === "probability_duration") {
      const unit = element("div", "unit");
      unit.append(input, element("span", null, percent ? "%" : "秒"));
      control.append(unit);
    }
  } else {
    const list = spec.type === "list";
    if (list || spec.type === "text") {
      row.classList.add("stack");
      input = element("textarea");
      input.rows = list ? 4 : 9;
      input.spellcheck = false;
      if (list) description.append(element("span", "muted", "每行一项"));
    }
    input.value = list ? value.join("\n") : value;
    input.oninput = () => change(key, list ? input.value.split("\n").filter(line => line.length) : input.value);
  }
  input.id = title.htmlFor;
  if (!control.contains(input)) control.append(input);
  row.append(control);
  row.classList.toggle("invalid", invalid.has(key));
  return row;
}

function renderGroup(group) {
  if (!group.fields.length) return;
  const card = element("section", "card");
  const head = element("div", "card-head");
  head.append(element("h2", null, group.title));
  card.append(head);
  if (group.fields.includes(primaryKey)) modelList(card);
  for (const key of group.fields) {
    if (key !== primaryKey && key !== backupKey) card.append(field(key));
  }
  $("editor").append(card);
}

function navigate(index, tab = 0, key = null) {
  $("search").value = "";
  sectionIndex = index;
  tabIndex = tab;
  render();
  window.scrollTo(0, 0);
  if (key) {
    const input = $("value-" + key) || document.querySelector(".model select");
    if (input) {
      input.scrollIntoView({block:"center"});
      input.focus({preventScroll:true});
    }
  }
}

function renderSearch(query) {
  $("title").textContent = "搜索结果";
  const results = element("div", "results");
  sections.forEach((section, i) => {
    Object.entries(section.tabs).forEach(([tab, groups], j) => {
      for (const group of groups) {
        for (const key of group.fields) {
          const title = label(key);
          const crumb = section.label + " / " + tab;
          const terms = [key, title, group.title, crumb, key === primaryKey ? "决策模型 读空气模型" : ""];
          if (!terms.join(" ").toLowerCase().includes(query)) continue;
          const item = button(null, title, () => navigate(i, j, key));
          item.append(element("span", null, title), element("small", null, crumb));
          results.append(item);
        }
      }
    });
  });
  if (!results.children.length) results.append(element("p", "muted", "没有找到对应设置，试试其他关键词。"));
  $("editor").append(results);
}

function render() {
  const query = $("search").value.trim().toLowerCase();
  const section = sections[sectionIndex];
  $("mobile").value = sectionIndex;
  $("nav").querySelectorAll("button").forEach((node, index) => {
    node.setAttribute("aria-current", String(!query && index === sectionIndex));
  });
  $("editor").replaceChildren();
  $("tabs").replaceChildren();
  if (query) {
    renderSearch(query);
    return;
  }
  $("title").textContent = section.label;
  Object.keys(section.tabs).forEach((title, index) => {
    const tab = button(null, title, () => navigate(sectionIndex, index), true);
    tab.setAttribute("aria-current", String(index === tabIndex));
    $("tabs").append(tab);
  });
  Object.values(section.tabs)[tabIndex].forEach(renderGroup);
  const selected = $("tabs").children[tabIndex];
  $("tabs").scrollLeft = selected.offsetLeft - $("tabs").offsetLeft - 20;
}

function setup(data) {
  source = data;
  values = structuredClone(data.values);
  sections = settingsSections(data.schema);
  dirty.clear();
  invalid.clear();
  $("nav").replaceChildren();
  $("mobile").replaceChildren();
  sections.forEach((item, i) => {
    if (item.category) $("nav").append(element("small", null, item.category));
    $("nav").append(button(item.icon, item.label, () => navigate(i), true));
    $("mobile").add(new Option(item.label, i));
  });
  render();
}

async function api(method, payload) {
  if (!bridge) throw new Error("请在 AstrBot 插件页打开群聊管理。");
  await bridge.ready();
  const result = await bridge[method]("settings", payload);
  if (result?.status === "error") throw new Error(result.message);
  return result?.data ?? result;
}

async function sync(save) {
  if (busy) return;
  busy = true;
  updateState();
  let saved = false;
  try {
    if (save) {
      status("正在保存并重载 Group Chat Plus…");
      const changes = Object.fromEntries([...dirty].map(key => [key, values[key]]));
      const result = await api("apiPost", {revision: source.revision, changes});
      if (!result?.saved) throw new Error(result?.message || "保存失败，请重试。");
      saved = true;
    }
    const data = await api("apiGet", {});
    if (!data?.schema || !data.values || !data.providers) throw new Error("配置读取失败，请重新载入。");
    setup(data);
    status(save ? "已保存并应用" : "");
  } catch (error) {
    status((saved ? "已保存，请重新载入。 " : "") + (error.message || "请求失败，请重试。"), true);
  } finally {
    busy = false;
    updateState();
  }
}

$("mobile").onchange = event => navigate(Number(event.target.value));
$("search").oninput = () => { render(); window.scrollTo(0, 0); };
$("save").onclick = () => sync(true);
$("reset").onclick = () => {
  if (!dirty.size && !invalid.size) return sync(false);
  $("discard").returnValue = "";
  $("discard").showModal();
};
$("discard").onclose = () => {
  if ($("discard").returnValue === "discard") sync(false);
};
$("closePicker").onclick = () => $("picker").close();
$("close").onclick = () => $("details").close();
document.addEventListener("keydown", event => {
  if (document.querySelector("dialog[open]")) return;
  if (event.key === "/" && !event.target.matches("input,textarea,select")) {
    event.preventDefault();
    $("search").focus();
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
    event.preventDefault();
    if (!$("save").disabled) sync(true);
  }
});
window.addEventListener("beforeunload", event => {
  if (dirty.size || invalid.size) {
    event.preventDefault();
    event.returnValue = "";
  }
});
sync(false);
