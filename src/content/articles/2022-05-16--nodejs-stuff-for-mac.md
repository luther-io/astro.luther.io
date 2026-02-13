---
title: "NodeJS Stuff for Mac"
publishDate: "2022-05-16 21:05"
slug: nodejs-on-macos
description: "Notes on how to setup NodeJS on a Mac, using brew and NVM to keep multiple versions installed for easy testing"
tags:
  - macos
  - nodejs
---

### Install NVM and then install the version of node you need

```bash
 brew install nvm
 mkdir ~/.nvm
```

#### Add the following to the end of your .zshrc file, or load the nvm plugin if you're using oh-my-zsh.

```bash
  [ -s "/usr/local/opt/nvm/nvm.sh" ] && \. "/usr/local/opt/nvm/nvm.sh"  # This loads nvm
  [ -s "/usr/local/opt/nvm/etc/bash_completion.d/nvm" ] && \. "/usr/local/opt/nvm/etc/bash_completion.d/nvm"  # This loads nvm bash_completion
```

#### Open a new Terminal

```bash
nvm install --lts
node --version
v20.10.0


```
