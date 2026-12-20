You can hide users comments on https://hup.hu even when you're logged out.

How to use:

1) install the Violentmonkey (or Tampermonkey) extension,
2) create a new script,
3) paste this file and save,
4) reload hup.hu. Click "[hide]" next to a name to block,
5) Use the "Hidden users" button (bottom right) to restore.

Assumptions: HUP keeps data-comment-user-id on comments and puts replies in the next "div.indented"; the list is stored per browser (localStorage);only comments are hidden.

  // Settings:
  - const DEFAULT_USERS = {}; // used only on the first run: id -> name
  - const HIDE_CONTENT_DEFAULT = false; // newly blocked users: also hide topics, blogs, articles
  - const HIDE_REPLIES = false; // true: hide the whole reply thread of a hidden comment too
  - const HIDDEN_TAGS = ["pol"]; // Tags to hide: write each in quotes, separated by commas, no brackets needed, e.g. ["pol", "ai", "llm"]
