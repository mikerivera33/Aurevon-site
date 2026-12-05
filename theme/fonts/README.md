# Self-hosted labs fonts

Cabinet Grotesk (400, 500, 700, 800) and Satoshi (400, 500, 700), woff2, from
Fontshare (Indian Type Foundry), the same faces labs.aurevonvc.com loads from
the Fontshare CDN. Self-hosted so the enforcing CSP needs no new font host:
`font-src 'self'` already covers them.

License: ITF Free Font License, https://www.fontshare.com/licenses/itf-ffl

`@font-face` rules live in `theme/labs-theme.css`. Only weights the site
actually uses are shipped (it uses 400-800). To add a weight, download it from
`https://api.fontshare.com/v2/css?f[]=<family>@<weight>`, save it here as
`<family>-<weight>.woff2`, and add a matching `@font-face` rule.
