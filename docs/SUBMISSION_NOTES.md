# Submission Notes

## Code0 (CodeZero AI IDE) Extension Issue

The assignment requires using the Code0 VS Code extension during development. I want to be transparent about the status of that requirement:

- I installed `frigga.code0` (`CodeZero AI IDE`, version `2.3.5`, publisher Frigga Labs) in VS Code on Kali Linux (`~/.vscode/extensions/frigga.code0-2.3.5`).
- Earlier, an unrelated theme extension (`code0.code0-custom` v`0.1.0`, `"categories": ["Themes"]`) was also present, which provides only a color theme and no AI functionality.
- When I attempted to use `frigga.code0-2.3.5`, its CLI connection failed with:

```text
GitHub Copilot: CLI server connection failed: Error: write EPIPE
```

Because of this connection error, I could not complete Code0-assisted development activities before the submission deadline.

Accordingly:

- This repository does not contain fabricated Code0 prompts, responses, transcripts, or activity logs.
- I am not claiming that Code0 reviewed, generated, modified, or tested any code in this project.
- The Code0 requirement should be noted as incomplete due to the extension connection failure described above.

## Scope & Runtime Notes

- All features, tests, and documentation in this repository reflect the actual local code and verified test runs (`npm test` and `npm run build:client`).
- `npm run dev:memory` uses `mongodb-memory-server` (MongoDB `7.0.24`) and seeds demo accounts/records automatically; data resets whenever the server stops. Configure `MONGODB_URI` in `server/.env` with a MongoDB Atlas URI or local `mongod` instance for persistent storage.
- Public registration is restricted to `developer` accounts. Reviewer accounts are provisioned directly in MongoDB or via the local seed script (`server/src/utils/seed.js`).
