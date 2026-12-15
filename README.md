# 🌸 Rosé Rates — Currency Converter with API Integration

Currency converter with live exchange rates, in a soft pink-lavender style.
Course project: **Web Programming and Design (Frontend)**, Ala-Too International University.

**Author:** Маликова Нагима, group SCA-25A

## Links

| What | Link |
|------|------|
| Live site | https://nagima465.github.io/currency-converter/ |
| GitHub repository | https://github.com/nagima465/currency-converter |
| Figma mockup | https://www.figma.com/design/EnYW899qFECf5QwQgSPK9H/Currency-Converter-with-API-Integration |
| Presentation (PDF) | https://nagima465.github.io/currency-converter/presentation.pdf |

## QR codes

| Site | Figma | Presentation |
|------|-------|--------------|
| <img src="qr-site.svg" width="160" alt="QR site"> | <img src="qr-figma.svg" width="160" alt="QR Figma"> | <img src="qr-presentation.svg" width="160" alt="QR presentation"> |

## Features

- Convert between 160+ currencies using live rates from an API
- "⇄" button swaps the two currencies
- Amount validation: empty field, letters, zero, negative numbers
- "Popular rates" block: click a row to pick that currency
- History of the last 8 conversions (saved in `localStorage`)
- Loading message and clear error messages
- "API connected / API unavailable" status badge
- 10-second request timeout (`AbortController`) and fallback rates if the API fails
- "Copy result" button
- Responsive layout: desktop, tablet, phone
- Browser tab icon (favicon)

## Technologies

- HTML5, CSS3 (Grid, Flexbox, variables, animations)
- JavaScript (ES6+): `fetch`, `async/await`, `AbortController`, `localStorage`, `Intl`
- API: [ExchangeRate-API Open Access](https://www.exchangerate-api.com/docs/free) — free, no key needed

## Installation and launch

1. Download or clone the repository:
   ```bash
   git clone https://github.com/nagima465/currency-converter.git
   ```
2. Open the project folder.
3. Open `index.html` in a browser (double click), or use the **Live Server** extension in VS Code.
4. Or run a local server:
   ```bash
   python -m http.server 8000
   ```
   and open http://localhost:8000

An internet connection is needed (rates come from the API, fonts from Google Fonts).

## Project structure

```
currency-converter/
├── index.html            # page markup
├── normalize.css         # small CSS reset
├── style.css             # styles and responsive layout
├── script.js             # logic, API, history
├── favicon.svg           # icon file (the page also has an inline icon)
├── qr-site.svg           # QR code of the site
├── qr-figma.svg          # QR code of the Figma mockup
├── qr-presentation.svg   # QR code of the presentation
├── presentation.pdf      # presentation
└── README.md
```

## How it works (by function)

- `parseAmount` — turns the text into a number and checks it (`typeof`, `Number`, `isNaN`)
- `fetchWithTimeout` — `fetch` with `AbortController`, aborts after 10 seconds
- `getRates` — requests rates, checks status 429, errors and empty results, caches the answer
- `getErrorMessage` — turns an error into a clear message (no internet, no response, too many requests, empty result)
- `loadRates` — calls the API, updates the status badge, uses fallback rates on error
- `convert` — reads the form, calculates, shows the result, saves history
- `renderPopular`, `loadHistory`, `saveHistory`, `renderHistory` — popular rates and history
- `handleCopy` — copies the result to the clipboard

## API

Request: `GET https://open.er-api.com/v6/latest/USD`

The answer has a `rates` object with rates of all currencies to the base one. The amount is multiplied by the rate of the chosen currency. Rates are cached in page memory to avoid extra requests.

## Author

Маликова Нагима, group SCA-25A, Ala-Too International University.
