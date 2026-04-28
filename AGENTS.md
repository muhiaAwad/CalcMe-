# CalcMe — Agent Notes

## Project Overview
- **Name:** CalcMe
- **Type:** Single-page fitness tracker web app
- **Stack:** Vanilla JS only (no frameworks)
- **External dependency:** Chart.js loaded from `cdnjs.cloudflare.com`

## File Structure
| File | Responsibility |
|------|----------------|
| `index.html` | UI markup and layout |
| `style.css`  | Styling and CSS variables |
| `app.js`     | Core calculations (calories, volume, water) |
| `storage.js` | localStorage read/write |
| `charts.js`  | Chart.js rendering |

## Calorie Formula (Mifflin-St Jeor)

### BMR (Basal Metabolic Rate)
- **Male:**   `(10 × weight) + (6.25 × height) - (5 × age) + 5`
- **Female:** `(10 × weight) + (6.25 × height) - (5 × age) - 161`

### TDEE (Total Daily Energy Expenditure)
```
TDEE = BMR × activity_factor
```

## localStorage Schema (Per-Day Entry)

```json
{
  "date": "YYYY-MM-DD",
  "profile": {
    "weight": number,
    "height": number,
    "age": number,
    "gender": "male" | "female",
    "activity": number,
    "goal": "lose" | "maintain" | "gain"
  },
  "exercises": [
    {
      "name": string,
      "sets": number,
      "reps": number,
      "weight_kg": number
    }
  ],
  "water_ml": number,
  "sleep_hours": number
}
```

## Constraints & Rules
- **No frameworks** — plain JavaScript only.
- **Only cdnjs.cloudflare.com** is allowed for external scripts.
- **All displayed numbers** must be passed through `Math.round()` before rendering.
- **Auto-save** must be debounced at **500 ms**.
- **Never break the localStorage schema** — maintain backward compatibility when extending.
- **Independent calculations** — calories, workout, and water sections must calculate independently. Profile fields alone drive calorie results; workout fields alone drive volume; water tracker alone drives hydration. No section should require data from another to produce its own results.
