// The beginnings that only a secret has, each with the letters that follow. Behind each stands the service it belongs to:
// SERVICES.md lists the same names, and a test compares the two.
// How many have to follow is kept small where the beginning is sure, so that a token is also seen when it is cut off.
const r = String.raw;

export const KNOWN = [
  // models and their providers
  r`sk-ant-[\w-]{2,}`, // Anthropic
  r`sk-(?:proj|svcacct|admin|or|lf)-[\w-]{2,}`, // OpenAI, OpenRouter, Langfuse
  r`sk-(?!ssh|ecdsa)(?=[\w-]*\d)[\w-]{12,}`, // OpenAI, DeepSeek
  r`sk_[0-9a-f]{32,}`, // ElevenLabs
  r`gsk_[A-Za-z0-9]{16,}`, // Groq
  r`hf_[A-Za-z0-9]{16,}`, // Hugging Face
  r`r8_[A-Za-z0-9]{16,}`, // Replicate
  r`(?:xai|pplx|nvapi|csk|tvly|jina)[-_](?=[\w-]*\d)[\w-]{16,}`, // xAI (Grok), Perplexity, NVIDIA, Cerebras, Tavily, Jina AI
  r`lsv2_(?:pt|sk)_\w{8,}`, // LangSmith
  // code and packages
  r`gh[pousr]_[A-Za-z0-9]{2,}`, // GitHub
  r`github_pat_\w{2,}`, // GitHub
  r`gl(?:pat|ptt|cbt|dt|rt|soat|agent|ft|imt|oas|ffct)-[\w.-]{2,}`, // GitLab
  r`ATBB[A-Za-z0-9]{20,}`, // Bitbucket
  r`AT(?:ATT|CTT)3x[\w=+/-]{6,}`, // Atlassian
  r`npm_[A-Za-z0-9]{16,}`, // npm
  r`pypi-[\w-]{12,}`, // PyPI
  r`rubygems_[0-9a-f]{16,}`, // RubyGems
  r`cio[A-Za-z0-9]{32}`, // crates.io
  r`dckr_[op]at_[\w-]{4,}`, // Docker Hub
  r`CCIPAT_[\w-]{8,}`, // CircleCI
  r`bk[ua]a?_[0-9a-f]{16,}`, // Buildkite
  r`sntry[su]_[\w+/=]{8,}`, // Sentry
  r`PMAK-[0-9a-f]{8,}[\w-]*`, // Postman
  // clouds
  r`(?:AKIA|ASIA|ABIA|ACCA)[A-Z0-9]{6,16}(?![A-Za-z0-9])`, // AWS
  r`AIza[\w-]{6,}`, // Google
  r`ya29\.[\w.-]{4,}`, // Google
  r`GOCSPX-[\w-]{4,}`, // Google
  r`1//0[\w-]{20,}`, // Google
  r`\w{3}\dQ~[\w.~-]{20,}`, // Microsoft Azure
  r`LTAI[A-Za-z0-9]{12,}`, // Alibaba Cloud
  r`do[opr]_v1_[0-9a-f]{4,}`, // DigitalOcean
  r`HRKU-[\w-]{16,}`, // Heroku
  r`nfp_[A-Za-z0-9]{16,}`, // Netlify
  r`vc[piar]_[A-Za-z0-9]{16,}`, // Vercel
  r`(?:fm[12]|fo1)_[\w+/=-]{16,}`, // Fly.io
  r`sb[pa]_[0-9a-f]{8,}`, // Supabase
  r`sb_secret_[\w-]{4,}`, // Supabase
  r`pscale_(?:tkn|pw|oauth)_[\w.=-]{4,}`, // PlanetScale
  r`pul-[0-9a-f]{20,}`, // Pulumi
  r`[A-Za-z0-9]{14}\.atlasv1\.[\w=-]{4,}`, // HCP Terraform
  r`dapi[0-9a-f]{16,}`, // Databricks
  r`dp\.(?:pt|st|ct|sa|scim|audit)\.[\w.-]{8,}`, // Doppler
  r`hv[sbr]\.[\w-]{4,}`, // HashiCorp Vault
  r`tskey-[\w-]{4,}`, // Tailscale
  r`gl(?:sa|c)_[\w+/=]{8,}`, // Grafana
  r`NRAK-[A-Z0-9]{8,}`, // New Relic
  r`dt0[a-z]\d\d\.[A-Z0-9]{8,}\.[A-Z0-9]*`, // Dynatrace
  // money, mail, chat, tools
  r`[sr]k_(?:live|test|prod)_\w{3,}`, // Stripe
  r`whsec_[\w+/=]{3,}`, // Stripe
  r`sq0(?:atp|csp)-[\w-]{8,}`, // Square
  r`shp(?:at|ca|pa|ss)_[0-9a-fA-F]{4,}`, // Shopify
  r`SG\.[\w-]{10,}\.[\w-]{4,}`, // SendGrid
  r`SK[0-9a-f]{32}`, // Twilio
  r`key-[0-9a-f]{32}`, // Mailgun
  r`[0-9a-f]{32}-us\d{1,2}`, // Mailchimp
  r`xkeysib-[0-9a-f]{8,}[\w-]*`, // Brevo
  r`re_[A-Za-z0-9]{6,}_[A-Za-z0-9]{12,}`, // Resend
  r`xox[a-z](?:\.xox[a-z])?-[\w-]{3,}`, // Slack
  r`xapp-[\w-]{4,}`, // Slack
  r`[MNO][\w-]{23,27}\.[\w-]{6}\.[\w-]{27,}`, // Discord
  r`(?:bot)?\d{8,10}:AA[\w-]{20,}`, // Telegram
  r`EAA[A-Za-z0-9]{30,}`, // Meta
  r`lin_(?:api|oauth)_\w{4,}`, // Linear
  r`fig[dou]r?_[\w-]{8,}`, // Figma
  r`(?:ntn|secret)_[A-Za-z0-9]{30,}`, // Notion
  r`pat[A-Za-z0-9]{14}\.[0-9a-f]{8,}`, // Airtable
  r`sk\.eyJ[\w.-]{4,}`, // Mapbox
  // for everything
  r`eyJ[\w-]{8,}(?:\.[\w-]*){0,4}`,
  r`ops_eyJ[\w-]{4,}`, // 1Password
  r`AGE-SECRET-KEY-1[A-Z0-9]{2,}`, // age
  r`[xt]prv[A-Za-z0-9]{20,}`,
  // a password as a system keeps it: $6$salt$hash
  r`\$(?:[1-7]|2[abxy]?|y|apr1|argon2\w*|scrypt|pbkdf2[\w-]*)\$[^\s"':]{8,}`,
  r`\{S?SHA\d*\}[A-Za-z0-9+/=]{16,}`,
];
