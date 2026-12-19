# Brzo kucanje

Igra kucanja na srpskom u piksel stilu, za browser i Windows.

## Pokretanje lokalnog servera

Potrebni su [Git](https://git-scm.com) i [Node.js](https://nodejs.org) 22.12 ili noviji.

```bash
git clone https://github.com/ivkeapp/fast-typing-game.git
cd fast-typing-game
npm install
npm run dev
```

Igra se sama otvara na http://localhost:5280. Izmene u kodu se odmah vide u browseru, a server se gasi sa `Ctrl+C`.

`npm install` je potreban samo prvi put i kad se promeni `package.json`.

### Ako nešto ne radi

- **`Could not read package.json`**: terminal nije u folderu projekta. Prvo uradi `cd fast-typing-game`.
- **`Port 5280 is already in use`**: server već radi u drugom terminalu. Otvori adresu iznad ili ugasi taj server.
- **Nema muzike**: browser pušta zvuk tek posle prvog klika ili tastera.

## Ostale komande

| Komanda | Šta radi |
|---|---|
| `npm run build` | pravi gotovu verziju za web u folderu `dist` |
| `npm run preview` | prikazuje tu gotovu verziju na http://localhost:5281 |
| `npm run app` | pokreće Windows verziju (Electron) |
| `npm run pack` | pakuje instalaciju i portable `.exe` u folder `release` |

Za `npm run pack` projekat treba da bude u folderu sa kratkom putanjom, na primer `C:\projekti\fast-typing-game`. Windows alat za instalacije ne podnosi putanje duže od 260 znakova.

## Gde je šta

- `src/main.js`: logika igre, meni i podešavanja
- `src/words.js`: reči i rečenice
- `src/sound.js`: muzika i zvučni efekti
- `src/scores.js`, `src/online.js`: lista najboljih rezultata
- `src/style.css`, `src/ui/`: izgled i sličice
- `electron/`: prozor Windows verzije

## Online rezultati

Lista najboljih rezultata koristi Firebase projekat iz `src/firebase-config.js`. **To je prava, javna lista i tokom razvoja**: rezultat se šalje kad upišeš nadimak u igri. Da razvijaš bez nje, privremeno stavi `export const firebaseConfig = null;`.

Pravila baze su u `firestore.rules`. Izmena tog fajla ne važi dok se pravila ne objave u Firebase konzoli (Firestore → Rules).

Izvori muzike i fontova su u [CREDITS.md](CREDITS.md).
