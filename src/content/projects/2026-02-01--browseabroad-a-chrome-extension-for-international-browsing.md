---
title: "BrowseAbroad - A Chrome Extension for International Browsing"
description: "A Chrome extension for automatic currency conversion when browsing across countries."
tags:
  - Chrome Extension
  - JavaScript
  - Open Source
  - AI
  - BrowseAbroad
publishDate: 2026-02-01
slug: browseabroad
status: Shipped
stack: Chrome Extension · JavaScript
links:
  - label: BrowseAbroad on GitHub
    url: https://github.com/vidluther/BrowseAbroad
---

## Navigating the Web Across Borders

BrowseAbroad is a browser extension built for anyone living between countries. It automatically detects prices on web pages and shows currency conversions on hover.

### What it does

- Detects INR and USD prices on any webpage automatically
- Shows converted values on hover — no clicking, no tab switching
- Fetches live exchange rates (cached for 24 hours)
- Works on Amazon India, Amazon US, Namecheap, Dell India, and more
- Optional manual rate override if your bank uses a different rate

### Built with Claude Code

99% of the extension code was written by [Claude Code](https://claude.ai/code). The entire Chrome extension — content scripts, service worker, popup UI, price detection logic — was built through conversational prompts describing the problem and testing on real websites.

### What's planned

- Unit converter (cm/inches, kg/lbs, temperatures)
- Firefox extension
- Safari extension

Check it out at: [BrowseAbroad on GitHub](https://github.com/vidluther/BrowseAbroad)
