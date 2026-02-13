---
title: "Installing Plausible Analytics on a Jekyll Site with Minimal Mistakes"
tags:
  - "analytics"
publishDate: "2022-05-16 21:05"
slug: plausible-analytics-with-jekyll

description: "Installing Plausible Analytics with Jekyll and Minimal Mistakes"
show_date: true
---

It seems these days you need to be certified by Google to setup Google Analytics for your webiste. With [Plausible Analytics](https://plausible.io) you sign up, add less than 1KB of code to your site, and you're up and running.

For those who don't know, [Plausible Analytics](https://plausible.io) is a relatively new, web analytics company/service, what makes them special to me aside from ease of use, is that they're committed to privacy first, GDPR compliance, and they aren't tracking you or I across the web. Their business model doesn't not have a free tier, website owners pay a very reasonable fee, and in return they get simple analytics about how well their website is doing. For the advanced SEO guys, they also [integrate with Google Search Console](https://plausible.io/docs/google-search-console-integration).

For this website, all I want to know is

1. How many people visit the website?
1. What pages are popular?
1. What is driving traffic to the website?
1. What devices people are using to get to this website?
1. Maybe one day I'll need to know more, I can [create and track goals](https://plausible.io/docs/goal-conversions/)

[The documentation for PA is extensive](https://plausible.io/docs/) so you should check it out and see if it does some advanced things you feel you need.

Anyway, this site is powered by Jekyll and uses the Minimal Mistakes theme, which has support for Analytics built in, so all you need to do is edit your \_config.yml

```yml
analytics:
  provider: "custom"
```

And then modify _\_includes/analytics-providers/custom.html_.

You could use the jekyll-analytics gem, but you need to be [aware of this issue](https://github.com/hendrikschneider/jekyll-analytics/issues/47) when it comes to making it work with Plausible.
