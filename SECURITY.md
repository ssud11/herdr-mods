# Security

A mod for Herdr is trusted code: it runs with the rights of your account. So reports are welcome.

**Hush missed a secret.** That is expected now and then and no security hole. Open an issue and describe the form, for example "the third word after `tool login`". Never write the secret itself, not even an old one.

**Something worse:** the original text goes out although the window showed it hidden, a secret is written to a file, or text in a terminal makes a mod do something. Please write no public issue. Open the **Security** tab of this repository and choose **Report a vulnerability**. Say what you did, what happened, and your version (`herdr-app --version`) and system.

One person looks after this. You get an answer as soon as possible, but no time is promised. Fixes go into `main`; older versions get none.

A fault in Herdr itself belongs to the [Herdr project](https://herdr.dev).
