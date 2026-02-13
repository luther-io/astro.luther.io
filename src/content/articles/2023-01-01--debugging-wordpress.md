---
title: "Debugging WordPress"
publishDate: "2023-01-01"
slug: debugging-wordpress
description: "Tips and Tricks on how to debug WordPress sites"
tags:
  - wordpress
author_profile: true
toc: true
categories:
  - wordpress
related: true
show_date: false
---

### Changes to wp-config.php

Copy/paste some or all of these lines into your wp-config.php

```php
 define('WP_DEBUG',true);
 define('WP_DEBUG_DISPLAY', false);

// Go look for $_DOCROOT/wp-content/debug.log
 define('WP_DEBUG_LOG', true);

 define( 'SCRIPT_DEBUG', true );
 define( 'SAVEQUERIES', true );
```

#### Plugins that can help with debugging

These plugins can help you get more information without having to go into a terminal.

- [Debug Bar](https://wordpress.org/plugins/debug-bar/)
- [Query Monitor](https://wordpress.org/plugins/query-monitor/)
- [Health Check and Troubleshooting](https://wordpress.org/plugins/health-check/)
