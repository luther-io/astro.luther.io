---
title: "Secure Hook Inspector"
description: "A personal/secure requestbin or private pipedream or webhook.site"
tags:
  - Webhooks
  - Node
publishDate: 2023-01-01
slug: shookinspector
status: Shipped
stack: Node
links:
  - label: Secure Hook Inspector on GitHub
    url: https://github.com/vidluther/shookinspector
---

# A way to inspect and debug Webhooks

Check out the <a href="https://github.com/vidluther/shookinspector"> Secure Hook Inspector Github Project </a>

This project solves a need that keeps coming up in my line of work.

> I need to send some data (payload) to an external service or webhook, but before I start sending to the production instance, I need to make sure I'm sending the right format.

Or

> I have a third party service sending me a payload, but I need to debug and log what they're sending before I can integrate in staging or production.

But, I couldn't test the payload on a third party service like Request bin, pipedream, or webhook.site, due to the nature of the data. I deal with a lot of private information that I really can't be sending to third parties, so I had to build my own logger/consumer.. and then expose that to whatever I'm integrating with.
