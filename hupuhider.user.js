// Run: 1) install the Violentmonkey (or Tampermonkey) extension, 2) create a new script,
// 3) paste this file and save, 4) reload hup.hu. Click "[hide]" next to a name to block,
// use the "Hidden users" button (bottom right) to restore.
// Assumptions: HUP keeps data-comment-user-id on comments and puts replies in the next
// "div.indented"; the list is stored per browser (localStorage); only comments are hidden.

// ==UserScript==
// @name         HUP user hider
// @version      1.0
// @match        https://hup.hu/*
// @grant        none
// @license      MIT
// @author       summoner
// ==/UserScript==

(function () {
  "use strict";

  // Settings
  const DEFAULT_USERS = {}; // used only on the first run: id -> name
  const HIDE_REPLIES = false; // true: hide the whole reply thread too
  const STORAGE_KEY = "hupHiddenUsers";

  let users = { ...DEFAULT_USERS };
  try {
    users = JSON.parse(localStorage.getItem(STORAGE_KEY)) || users;
  } catch (e) {
    console.error("HUP hide users: cannot read the saved list:", e);
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(users));
    } catch (e) {
      alert("Cannot save the hidden user list: " + e.message);
    }
  }

  function apply() {
    document.querySelectorAll("#comments div.indented").forEach((d) => (d.style.display = ""));
    document.querySelectorAll("article[data-comment-user-id]").forEach((c) => {
      const hidden = c.dataset.commentUserId in users;
      c.style.display = hidden ? "none" : "";
      const next = c.nextElementSibling;
      if (hidden && HIDE_REPLIES && next && next.matches("div.indented")) {
        next.style.display = "none";
      }
    });
    toggle.textContent = "Hidden users (" + Object.keys(users).length + ")";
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
    for (const [id, name] of Object.entries(users)) {
      const row = document.createElement("div");
      row.append(name + " (" + id + ") ", makeButton("restore", () => {
        delete users[id];
        save();
        apply();
      }));
      list.append(row);
    }
  }

  const box = document.createElement("div");
  box.style.cssText = "position:fixed;right:10px;bottom:10px;z-index:9999;padding:6px;" +
    "background:#fff;color:#000;border:1px solid #888;max-height:60vh;overflow:auto";
  const list = document.createElement("div");
  list.hidden = true;
  const toggle = makeButton("", () => (list.hidden = !list.hidden));
  box.append(list, toggle);
  document.body.append(box);

  // Add a "[hide]" button after every comment author name
  // Logged in the name is a link (.username), logged out it is a plain span
  const AUTHOR = ".comment__submitted .username, .comment__submitted > span:not(.username_postfix)";
  document.querySelectorAll("article[data-comment-user-id]").forEach((c) => {
    const author = c.querySelector(AUTHOR);
    if (!author) return;
    const btn = makeButton("[hide]", () => {
      users[c.dataset.commentUserId] = author.textContent.trim();
      save();
      apply();
    });
    btn.style.cssText = "border:0;background:none;cursor:pointer;font-size:smaller";
    author.after(" ", btn);
  });

  apply();
})();
