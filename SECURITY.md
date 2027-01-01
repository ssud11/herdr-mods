# Security

A Herdr mod runs with the same rights as your user account, so we take reports seriously.

**Hush missed a secret.** This can happen and isn't a vulnerability. Please open an issue and describe what the secret looks like, for example "the third word after `tool login`". Never include the secret itself, not even an old one.

**Anything more serious,** for example:

- the original text is shared although the window showed it as hidden
- a secret is written to a file
- text in a terminal makes a mod do something

Please don't open a public issue for these. Go to the **Security** tab of this repository and choose **Report a vulnerability**. Tell us what you did, what happened, your operating system and your version (`herdr-app --version`).

One person maintains this project. You'll get an answer as soon as possible, but we can't promise a time. Fixes go into the latest version only.

Problems in Herdr itself belong to the [Herdr project](https://herdr.dev).
