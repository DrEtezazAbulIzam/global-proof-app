# Deployment

This repository is **not deployed on a server**. It holds the app code and builds the phone apps:

- **Android / iPhone:** GitHub Actions (see `MOBILE.md`).
- **Web version:** built and served by **global-proof-web**, which includes this repository as a submodule.
  After a change here, publish it on the web with:
  ```bash
  cd global-proof-web && git submodule update --remote app && git commit -am "Web: app updated" && git push
  ```
  then the server admin runs the update in global-proof-web (`DEPLOY.md` there).
