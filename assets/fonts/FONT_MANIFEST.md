# Bundled Font Manifest

The screenshot editor must bundle a small curated font set instead of enumerating every font installed on Windows.

## Arabic families
| Family | Upstream source | License to verify |
|---|---|---|
| Cairo | https://github.com/google/fonts/tree/main/ofl/cairo | SIL Open Font License 1.1 |
| Tajawal | https://github.com/google/fonts/tree/main/ofl/tajawal | SIL Open Font License 1.1 |
| IBM Plex Sans Arabic | https://github.com/google/fonts/tree/main/ofl/ibmplexsansarabic | SIL Open Font License 1.1; preserve Reserved Font Name rules |
| Almarai | https://github.com/google/fonts/tree/main/ofl/almarai | SIL Open Font License 1.1 |
| Noto Sans Arabic | https://github.com/google/fonts/tree/main/ofl/notosansarabic | SIL Open Font License 1.1 |

## English families
| Family | Upstream source | License to verify |
|---|---|---|
| Inter | https://github.com/google/fonts/tree/main/ofl/inter | SIL Open Font License 1.1 |
| Roboto | https://github.com/google/fonts/tree/main/ofl/roboto | SIL Open Font License 1.1 |
| Poppins | https://github.com/google/fonts/tree/main/ofl/poppins | SIL Open Font License 1.1 |
| Montserrat | https://github.com/google/fonts/tree/main/ofl/montserrat | SIL Open Font License 1.1 |
| Open Sans | https://github.com/google/fonts/tree/main/ofl/opensans | SIL Open Font License 1.1 |

## Implementation requirements
- Download from the official Google Fonts repository, not third-party mirrors.
- Bundle only required variable/static weights to control package size.
- Preserve upstream font filenames and license/copyright files.
- Do not modify font outlines or rename reserved font families.
- Register fonts locally with `@font-face`; never load fonts from a remote CDN at runtime.
- Screenshot editor exposes all ten families.
- Test Arabic shaping, diacritics, punctuation, mixed Arabic/Latin and Text Stroke.

The public source includes the editor font binaries and their [license notices](licenses/). The optional interface typeface is handled separately.

## Interface typeface

The Arabic and English interface uses the original thmanyah sans faces. The five OTF files are supplied locally through `assets/fonts/thmanyah-sans/` in development or `fonts/thmanyah-sans/` in the installed application's local profile. Windows-installed faces also work. The font files stay out of public source and installer artifacts. [Official terms](https://font.thmanyah.com/licenses)
