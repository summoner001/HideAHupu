// Run: 1) install Violentmonkey or Tampermonkey, 2) create a new script, paste this file, save,
// 3) reload hup.hu. Block users with the "[hide]" button, manage them in the "Hidden" panel.
// Assumptions: authors are matched by user id (links), otherwise by name; sidebar lists without
// author can only be tag-filtered; the list is stored per browser (localStorage).
// Per user, the ticks in the panel list decide what else is hidden (hover them for details).

// ==UserScript==
// @name         HUP user hider
// @version      1.1
// @description  Hide users, [pol] tagged content and chosen words and mentions of hidden users on hup.hu
// @match        https://hup.hu/*
// @homepageURL  https://github.com/summoner001/HideAHupu
// @downloadURL  https://raw.githubusercontent.com/summoner001/HideAHupu/refs/heads/main/hupuhider.user.js
// @grant        none
// @license      MIT
// @author       summoner
// ==/UserScript==

(function () {
  "use strict";

  // Settings
  const DEFAULT_USERS = {}; // used only on the first run: id -> name
  const HIDE_CONTENT_DEFAULT = false; // if true: newly blocked users: also hide topics, blogs, articles
  const HIDE_REPLIES = false; // if true: hide the whole reply thread of a hidden comment too
  const HIDDEN_TAGS = ["pol"]; // Tags to hide: write each in quotes, separated by commas, no brackets needed, e.g. ["pol", "ai", "llm"]
  const HIDDEN_WORDS = []; // Words to hide anywhere in a title, in quotes, separated by commas, e.g. ["internet", "bitcoin"]
  const HIDDEN_TEXT = []; // Words to hide in the text of comments and posts, in quotes, separated by commas, e.g. ["internet", "bitcoin"]
  const HIDE_MENTIONS_DEFAULT = false; // if true: newly blocked users: also hide titles and texts that mention their name
  const STORAGE_KEY = "hupHiddenUsers";

  // users: key (user id or "name:<lowercase name>") -> { name, content, mentions }
  let users = {};
  let forced = false; // "Show anyway" was clicked on a blocked page
  try {
    users = JSON.parse(localStorage.getItem(STORAGE_KEY)) || DEFAULT_USERS;
  } catch (e) {
    console.error("HUP user hider: cannot read the saved data:", e);
  }
  // Older versions stored only the name as a string
  for (const [key, value] of Object.entries(users)) {
    if (typeof value === "string") {
      users[key] = { name: value, content: HIDE_CONTENT_DEFAULT, mentions: HIDE_MENTIONS_DEFAULT };
    }
    users[key].mentions = !!users[key].mentions;
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(users));
    } catch (e) {
      alert("Cannot save the hidden user list: " + e.message);
    }
  }

  const COMMENT_AUTHOR =
    ".comment__submitted .username, .comment__submitted > span:not(.username_postfix)";
  const clean = (el) => (el ? el.textContent.trim() : "");

  function userIdOf(el) {
    const a = el.matches("a[href*='/user/']") ? el : el.querySelector("a[href*='/user/']");
    const m = a && a.getAttribute("href").match(/\/user\/(\d+)/);
    return m ? m[1] : "";
  }

  function hasHiddenTag(title, tagLinks) {
    const text = title.toLowerCase();
    const tags = Array.from(tagLinks, (a) => clean(a).toLowerCase());
    return HIDDEN_TAGS.some((t) => {
      const tag = t.toLowerCase();
      return text.includes("[" + tag + "]") || tags.includes(tag) || tags.includes("[" + tag + "]");
    });
  }

  function hasHiddenWord(title) {
    const text = title.toLowerCase();
    return HIDDEN_WORDS.some((w) => w && text.includes(w.toLowerCase()));
  }

  // True if the text field of an item (comment, post, teaser) contains a hidden word
  function hasHiddenText(item, selector) {
    if (!HIDDEN_TEXT.length) return false;
    const field = item.querySelector(selector);
    const text = field ? field.textContent.toLowerCase() : "";
    return HIDDEN_TEXT.some((w) => w && text.includes(w.toLowerCase()));
  }

  // Matches the name of any user with "mentions" ticked as a whole word (e.g. "bzt", "bzt-nek")
  function mentionRegex() {
    const names = Object.values(users)
      .filter((e) => e.mentions)
      .map((e) => e.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .filter(Boolean);
    if (!names.length) return null;
    return new RegExp("(?<![\\p{L}\\p{N}_])(?:" + names.join("|") + ")(?![\\p{L}\\p{N}_])", "iu");
  }

  const textOf = (item, selector) => clean(item.querySelector(selector));

  const isBlockedTitle = (title, tagLinks) => hasHiddenTag(title, tagLinks) || hasHiddenWord(title);

  function show(el, hidden) {
    el.style.display = hidden ? "none" : "";
  }

  function apply() {
    const byName = new Map();
    for (const e of Object.values(users)) {
      const key = e.name.toLowerCase();
      const old = byName.get(key);
      byName.set(key, old ? { ...old, content: old.content || e.content } : e);
    }
    const entryOf = (item) => {
      const id = item.dataset.authorId;
      if (id && id in users) return users[id];
      return byName.get((item.dataset.authorName || "").toLowerCase());
    };
    const mention = mentionRegex();
    const mentioned = (text) => !!mention && mention.test(text);
    const titleHidden = (title, tags) => isBlockedTitle(title, tags) || mentioned(title);
    const textHidden = (item, selector) =>
      hasHiddenText(item, selector) || mentioned(textOf(item, selector));
    const userHidden = (item) => !!entryOf(item);
    const contentHidden = (item) => !!(entryOf(item) && entryOf(item).content);

    // Sidebar lists have only titles: tag filter only
    document.querySelectorAll('[class*="region-sidebar"] li').forEach((li) => {
      const link = li.querySelector('a[href*="/node/"], a[href*="/cikkek/"]');
      if (link) show(li, titleHidden(clean(link), []));
    });

    // Topic tables: forum lists, front page "active topics", etc.
    document
      .querySelectorAll("table.forum__topic_list tbody tr, table.views-view-table tbody tr")
      .forEach((row) => {
        const link = row.querySelector('a[href*="/node/"]');
        show(row, contentHidden(row) || (!!link && titleHidden(clean(link), [])));
      });

    // News and blog teasers
    document.querySelectorAll("article.node--view-mode-teaser").forEach((a) => {
      const title = clean(a.querySelector("h2"));
      const tags = a.querySelectorAll(".field--name-field-tags a");
      const hidden = contentHidden(a) || titleHidden(title, tags) ||
        textHidden(a, ".field--name-teaser, .field--name-body");
      show(a.closest(".views-row") || a, hidden);
    });

    // Comments (also in the "top rated" sidebar list)
    document.querySelectorAll("#comments div.indented").forEach((d) => show(d, false));
    document.querySelectorAll("article[data-comment-user-id]").forEach((c) => {
      const hidden = userHidden(c);
      show(c.closest(".item-list li") || c, hidden || textHidden(c, ".field--name-comment-body"));
      const next = c.nextElementSibling;
      if (hidden && HIDE_REPLIES && next && next.matches("div.indented")) show(next, true);
    });

    // A whole page opened directly (topic, blog, article)
    const node = document.querySelector("article.node--view-mode-full");
    if (node && main) {
      const title = clean(document.querySelector("h1.page-title"));
      const tags = node.querySelectorAll(".field--name-field-tags a");
      let reason = "";
      if (hasHiddenTag(title, tags)) {
        reason = "it has a " + HIDDEN_TAGS.map((t) => "[" + t.toUpperCase() + "]").join(" / ") + " tag";
      } else if (hasHiddenWord(title)) {
        reason = "its title contains a hidden word";
      } else if (mentioned(title)) {
        reason = "its title mentions a hidden user";
      } else if (hasHiddenText(node, ".field--name-body")) {
        reason = "its text contains a hidden word";
      } else if (mentioned(textOf(node, ".field--name-body"))) {
        reason = "its text mentions a hidden user";
      } else if (contentHidden(node)) {
        reason = "its author (" + node.dataset.authorName + ") is hidden";
      }
      const blocked = !!reason && !forced;
      show(main, blocked);
      notice.hidden = !blocked;
      noticeText.textContent = "This page is blocked inside HUP because " + reason + ". ";
    }

    toggle.textContent = "Hidden (" + Object.keys(users).length + ")";
    renderList();
  }

  function makeButton(text, onClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.addEventListener("click", onClick);
    return b;
  }

  function renderList() {
    list.textContent = "";
    for (const [key, entry] of Object.entries(users)) {
      const row = document.createElement("div");
      const tick = document.createElement("input");
      tick.type = "checkbox";
      tick.checked = entry.content;
      tick.title = "Also hide topics, blogs and articles of this user";
      tick.addEventListener("change", () => {
        entry.content = tick.checked;
        save();
        apply();
      });
      const tickMentions = document.createElement("input");
      tickMentions.type = "checkbox";
      tickMentions.checked = entry.mentions;
      tickMentions.title = "Also hide titles, posts and comments that mention the name of this user";
      tickMentions.addEventListener("change", () => {
        entry.mentions = tickMentions.checked;
        save();
        apply();
      });
      row.append(tick, tickMentions, " " + entry.name + " ", makeButton("restore", () => {
        delete users[key];
        save();
        apply();
      }));
      list.append(row);
    }
  }

  function block(key, name) {
    const old = users[key];
    users[key] = {
      name,
      content: old ? old.content : HIDE_CONTENT_DEFAULT,
      mentions: old ? old.mentions : HIDE_MENTIONS_DEFAULT,
    };
    save();
    apply();
  }

  // Store the author of an item on it and put a "[hide]" button after the name
  function register(item, target, fixedId) {
    const name = clean(target).replace(/\s+által[\s\S]*$/, "").trim();
    const id = fixedId || userIdOf(target);
    if (!name && !id) return;
    item.dataset.authorName = name;
    item.dataset.authorId = id;
    const btn = makeButton("[hide]", () => block(id || "name:" + name.toLowerCase(), name));
    btn.style.cssText = "border:0;background:none;cursor:pointer;font-size:smaller";
    if (target.matches("td")) target.append(" ", btn);
    else target.after(" ", btn);
  }

  // Panel (bottom right)
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;right:10px;bottom:10px;z-index:9999;padding:6px;" +
    "background:#fff;color:#000;border:1px solid #888;max-height:60vh;overflow:auto";
  const panel = document.createElement("div");
  panel.hidden = true;
  const list = document.createElement("div");
  panel.append(list);
  const toggle = makeButton("", () => (panel.hidden = !panel.hidden));
  box.append(panel, toggle);
  document.body.append(box);

  // Notice shown instead of a blocked page
  const main = document.getElementById("block-hup-theme-content");
  const notice = document.createElement("div");
  notice.style.cssText = "padding:20px;margin:20px 0;border:2px solid #c00;font-size:larger";
  notice.hidden = true;
  const noticeText = document.createElement("span");
  notice.append(noticeText, makeButton("Show anyway", () => {
    forced = true;
    apply();
  }));
  if (main) main.before(notice);

  // Register authors
  document.querySelectorAll("article[data-comment-user-id]").forEach((c) => {
    const author = c.querySelector(COMMENT_AUTHOR);
    if (author) register(c, author, c.dataset.commentUserId);
    else c.dataset.authorId = c.dataset.commentUserId; // e.g. the "top rated" list
  });
  document
    .querySelectorAll("table.forum__topic_list tbody tr, table.views-view-table tbody tr")
    .forEach((row) => {
      const target =
        row.querySelector(".forum__title .username, .views-field-uid a") ||
        row.querySelector(".forum__title > div + div > span, .views-field-uid");
      if (target) register(row, target);
    });
  document.querySelectorAll("article.node").forEach((a) => {
    const author = a.querySelector(".node__submitted .field--name-uid > *");
    if (author) register(a, author);
  });

  apply();
})();
