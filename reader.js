const get = (id) => document.getElementById(id);
const element = (tag, className, content) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
};
const safeTags = new Set("a b blockquote br code del div em figcaption figure h2 h3 h4 hr i img li ol p pre span strong table tbody td th thead tr ul".split(" "));
const linkedHosts = new Set(["www.zhihu.com", "www.teamo.xin"]);
const media = new Map();
let rows = [];
let selected = null;
let importVersion = 0;

function https(raw) {
  if (typeof raw !== "string") return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && !url.password && !url.username ? url : null;
  } catch {
    return null;
  }
}

function link(label, url) {
  const anchor = element("a", "", label);
  anchor.href = url;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  return anchor;
}

function format(html) {
  const fragment = element("template");
  fragment.innerHTML = typeof html === "string" ? html : "";
  return fragment.content;
}

function copyRich(source, target) {
  for (const child of source.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) {
      target.append(child.textContent);
      continue;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) continue;
    const tag = child.localName;
    if (!safeTags.has(tag)) continue;
    if (tag === "img") {
      const src = media.get(child.getAttribute("src"));
      if (src) {
        const img = element("img");
        img.src = src;
        img.alt = child.getAttribute("alt") || "配图";
        img.loading = "lazy";
        target.append(img);
      } else {
        target.append(element("span", "quiet", "（配图可从档案文件夹读取）"));
      }
      continue;
    }
    const href = child.getAttribute("href");
    const remote = tag === "a" ? https(href) : null;
    const safe = remote || (tag === "a" && media.get(href));
    const clean = safe ? link("", safe) : element(tag === "a" ? "span" : tag);
    copyRich(child, clean);
    target.append(clean);
  }
}

function rich(html) {
  const block = element("div", "post-body");
  copyRich(format(html), block);
  return block;
}

function makePost(comment, first) {
  const post = element("div", comment.is_answer_author === true ? "post author" : "post");
  const header = element("div", "post-header");
  header.append(element("strong", "", comment.name || "读者"));
  if (comment.is_answer_author === true) header.append(element("span", "badge", "答主"));
  if (first) header.append(element("span", "quiet", "一级评论"));
  if (comment.reply_to) header.append(element("span", "quiet", `回复 ${comment.reply_to}`));
  if (comment.created) header.append(element("time", "quiet", comment.created));
  post.append(header, rich(comment.body_html));
  return post;
}

function makeThread(thread, number) {
  const section = element("section", "thread");
  section.append(element("h3", "thread-title", `讨论 ${number}`), makePost(thread.root, true));
  if (thread.replies.length) {
    const details = element("details");
    const authorCount = thread.replies.filter((comment) => comment.is_answer_author === true).length;
    details.open = true;
    details.append(element("summary", "", `${thread.replies.length} 条回复 · ${authorCount} 条答主回复`));
    for (const reply of thread.replies) details.append(makePost(reply, false));
    section.append(details);
  }
  return section;
}

function showAnswer(row) {
  const view = get("answer");
  if (!row) {
    view.replaceChildren(element("p", "quiet", "没有匹配的回答。"));
    return;
  }
  const header = element("header");
  header.append(element("p", "kicker", row.author || "知乎回答"), element("h1", "", row.title),
    element("p", "quiet", row.published || ""));
  const links = element("p", "controls");
  for (const [label, raw] of [["知乎原文 ↗", row.answer_url], ["归档出处 ↗", row.archive_url]]) {
    const url = https(raw);
    if (url && linkedHosts.has(url.hostname)) links.append(link(label, url));
  }
  const jump = element("a", "", "跳到评论");
  jump.href = "#comments";
  links.append(jump);
  header.append(links);
  const body = rich(row.body_html);
  body.className = "text";
  const threads = element("section");
  threads.id = "comments";
  threads.append(element("h2", "", "答主参与的评论串"));
  if (row.threads.length) {
    const controls = element("div", "controls");
    const action = element("button", "button", "收起所有回复");
    action.type = "button";
    action.addEventListener("click", () => {
      const groups = [...threads.querySelectorAll("details")];
      const next = groups.some((group) => !group.open);
      for (const group of groups) group.open = next;
      action.textContent = next ? "收起所有回复" : "展开所有回复";
    });
    controls.append(element("p", "quiet", `${row.threads.length} 串`), action);
    threads.append(controls);
    row.threads.forEach((thread, index) => threads.append(makeThread(thread, index + 1)));
  } else {
    threads.append(element("p", "quiet", "存档中暂无答主参与的评论。"));
  }
  view.replaceChildren(header, body, threads);
}

function update() {
  const words = get("query").value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const discussed = get("discussed").checked;
  const visible = rows.filter((row) => (!discussed || row.threads.length) &&
    words.every((term) => row.searchText.includes(term)));
  if (!visible.includes(selected)) selected = visible[0];
  get("result-count").textContent = `${visible.length} 篇回答`;
  get("answers").replaceChildren(...visible.map((row) => {
    const button = element("button", "result", row.title);
    button.type = "button";
    button.append(element("small", "", `${row.published || ""} · ${row.threads.length} 串`));
    button.setAttribute("aria-current", String(selected === row));
    button.addEventListener("click", () => {
      selected = row;
      for (const entry of get("answers").children) {
        entry.setAttribute("aria-current", String(entry === button));
      }
      showAnswer(row);
      if (window.matchMedia("(max-width: 720px)").matches) get("answer").scrollIntoView();
    });
    return button;
  }));
  showAnswer(selected);
}

function parse(raw) {
  const known = new Set();
  return raw.trim().split(/\r?\n/u).filter((line) => line.trim()).map((line) => {
    const row = JSON.parse(line);
    if (!row || typeof row.title !== "string" || typeof row.answer_id !== "string" || !Array.isArray(row.threads) || known.has(row.answer_id)) {
      throw new Error("文件中的回答格式不符合要求。");
    }
    known.add(row.answer_id);
    row.threads = row.threads
      .filter((thread) => thread?.root && Array.isArray(thread.replies))
      .map((thread) => ({root: thread.root, replies: thread.replies.filter(Boolean)}))
      .filter(({root, replies}) => root.is_answer_author === true ||
        replies.some((reply) => reply.is_answer_author === true));
    row.searchText = [row.title, format(row.body_html).textContent, ...row.threads.flatMap(
      ({root, replies}) => [root, ...replies].map((comment) => format(comment.body_html).textContent),
    )].join(" ").toLowerCase();
    return row;
  });
}

async function importFiles(fileList) {
  if (!fileList.length) return;
  const version = ++importVersion;
  const files = [...fileList];
  const documentFile = files.find((file) => file.name === "answers.jsonl") ||
    (files.length === 1 && files[0].name.endsWith(".jsonl") ? files[0] : null);
  if (!documentFile) {
    get("status").textContent = "没有找到 answers.jsonl，请打开档案文件夹。";
    return;
  }
  get("status").textContent = "正在读取本地档案…";
  try {
    const imported = parse(await documentFile.text());
    if (version !== importVersion) return;
    if (!imported.length) throw new Error("文件没有回答。");
    for (const url of media.values()) URL.revokeObjectURL(url);
    media.clear();
    const base = documentFile.webkitRelativePath.slice(0, -documentFile.name.length);
    for (const file of files) {
      const path = file.webkitRelativePath.slice(base.length);
      if (/^media\/[\w.-]+\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(path)) {
        media.set(path, URL.createObjectURL(file));
      }
    }
    rows = imported;
    selected = null;
    get("query").value = "";
    get("landing").hidden = true;
    get("library").hidden = false;
    get("status").textContent = `已读取 ${rows.length} 篇回答${media.size ? `、${media.size} 个配图文件` : ""}。`;
    update();
  } catch {
    if (version === importVersion) get("status").textContent = "读取失败。请选择原始 answers.jsonl 或档案文件夹。";
  }
}

for (const id of ["directory", "file"]) get(id).addEventListener("change", ({target}) => {
  importFiles(target.files);
  target.value = "";
});
get("query").addEventListener("input", update);
get("discussed").addEventListener("change", update);
