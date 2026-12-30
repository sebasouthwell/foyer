# Teleparty
Uses the Teleparty already installed in Chrome, Edge or Brave. It is copied to Foyer's data folder on this PC with a small shim, because WebView2 has no toolbar or tabs, and copied again when that install updates. Nothing of Teleparty's is part of this project.

`ui/page.js` reads the party's chat from the page, for the phone. If the chat stops showing there, Teleparty has changed its page and the selectors in that file need another look.
