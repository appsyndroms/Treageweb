# Treageweb roadmap

## P0 — visa täckning och datans färskhet (status 2026-11-13)

Treageweb äger ingen insamling; den visar paket som modulerna byggt. Senaste
verifierade gemensamma underlag i Treageweb är Treage-batch **2026-11-12**.
Blankdiss hade 367 källrader, Reports 199 och Insider 267. Reports senaste
manifest är daterat 2026-11-13, men dess senast slutförda insamling var
2026-11-12; webben får inte presentera den manifestdagen som en ny dataomgång.

Högsta prioritet är att varje modulvy visar sin faktiska batch, datasetversion,
tidsmodell och täckning var för sig, samt varnar när en leverans är äldre eller
inte matchar Treages analyskvitto. Visa även `not_evaluated` och dess orsak;
saknad data får inte visas som `no_finding`. Treageweb ska inte själv räkna om
eller komplettera källornas analys.

## Nästa steg

- Visa batchdatum och kvitto-/dataset-ID från samma körning som Treage använde.
- Redovisa källornas `finding` / `no_finding` / `not_evaluated` och
  täckningsorsaker instrumentvis.
- Visa Treages mappningsluckor och mogna utfall per 5/20/60 handelsdagar.
- Behåll separata statusar för moduler som inte ingår i den dagliga kedjan.
- [x] Visa Treages verifierade CapitalActions-resultat på en egen
  `dist/capitalactions/`-sida med instrumentstatus, orsakskoder och protokoll 009
  från samma batch som Treage analyserade. Detta är en läsvy, inte en separat
  CapitalActions-insamlingswebb.
