# Building on our own server (free, no GitHub minutes)

GitHub gives private repositories a small number of free build minutes each month. Builds run on our own
server instead are free and unlimited. Do this once on the server (about 15 minutes):

1. For each repository (global-proof-app, global-proof-api, global-proof-web, global-proof-dashboard):
   GitHub → the repository → Settings → Actions → Runners → **New self-hosted runner** → Linux.
   Run the commands shown there on the server, each in its own folder, e.g. `/opt/runners/global-proof-app`
   (as a normal user, not root). Then make it a service that starts with the server:
   `sudo ./svc.sh install && sudo ./svc.sh start`
2. In each repository: Settings → Secrets and variables → Actions → **Variables** → New variable:
   name `RUNNER`, value `self-hosted`. From then on every build runs on the server.
3. For the Android app (global-proof-app only) the server also needs:
   - Node.js 22 and Java 21 (the workflow installs them itself if downloads are allowed)
   - the Android SDK: `sdkmanager "platform-tools" "platforms;android-35" "build-tools;35.0.0"`,
     and `ANDROID_HOME` set in the runner's `.env` file (`/opt/runners/global-proof-app/.env`), then restart the service.

To go back to GitHub's machines: delete the `RUNNER` variable.
The iPhone build needs a Mac and stays on GitHub (started by hand only).
