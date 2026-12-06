const query = document.getElementById("catalog-query");
const list = document.getElementById("catalog-list");
const status = document.getElementById("catalog-count");
const entries = Array.from(list.children, (item) => ({
  item,
  title: item.querySelector("h2").textContent.toLowerCase(),
}));

function filter() {
  const terms = query.value.toLowerCase().trim().split(/\s+/u).filter(Boolean);
  let matches = 0;
  for (const {item, title} of entries) {
    const visible = terms.every((term) => title.includes(term));
    item.hidden = !visible;
    matches += Number(visible);
  }
  status.textContent = matches ? `找到 ${matches} 篇回答` : "没有找到匹配的标题";
}

document.getElementById("search-panel").hidden = false;
query.addEventListener("input", filter);
filter();
