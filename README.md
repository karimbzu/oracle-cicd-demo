# Oracle Cloud CI/CD Demo: Separate CI and CD Pipelines
 
A beginner-friendly classroom project demonstrating from my own brach **two separate GitHub Actions workflows**:
A beginner-friendly classroom project demonstrating **two separate GitHub Actions workflows**:

- **CI (Continuous Integration):** tests the Node.js application, builds a Docker image, and publishes it to Docker Hub.
- **CD (Continuous Deployment):** starts only after the CI workflow completes successfully, connects to an Oracle Cloud Ubuntu VM over SSH, pulls the exact image built for that commit, and replaces the running container.

## 1. Architecture

```text
Student / Developer
        |
        | git push to main
        v
   GitHub repository
        |
        +------------------------------+
        |                              |
        v                              |
 CI Pipeline (ci.yml)                  |
  1. Checkout code                     |
  2. Set up Node.js                    |
  3. Run unit tests                    |
  4. Build Docker image                |
  5. Push image to Docker Hub          |
        |                              |
        v                              |
     Docker Hub                        |
        ^                              |
        |                              |
 CD Pipeline (cd.yml) <--- CI success |
  1. Triggered by workflow_run         |
  2. SSH to Oracle VM                  |
  3. Pull image by commit SHA          |
  4. Replace running container         |
        |                              |
        v                              |
 Oracle Cloud Ubuntu VM                |
  Docker container, port 80            |
        |                              |
        v                              |
 http://YOUR_ORACLE_PUBLIC_IP          |
```

The GitHub-hosted runner executes both workflows. The Oracle VM is the deployment target; it does not need a self-hosted GitHub Actions runner.

## 2. Project files

```text
oracle-cicd-two-pipeline/
├── .dockerignore
├── .gitignore
├── Dockerfile
├── README.md
├── app.js
├── package.json
├── test/
│   └── app.test.js
└── .github/
    └── workflows/
        ├── ci.yml
        └── cd.yml
```

## 3. Prerequisites

You need:

1. A GitHub account.
2. A Docker Hub account.
3. An Oracle Cloud Ubuntu VM with a public IP.
4. SSH access to the VM (normally user `ubuntu`).
5. Git installed on your computer.

This project assumes Ubuntu 22.04 or 24.04 on the VM. The application listens on container port `3000`; the deployment publishes it on VM port `80`.

## 4. Prepare the Oracle Cloud VM

Connect from your computer:

```bash
ssh -i path/to/your-oracle-private-key.pem ubuntu@YOUR_ORACLE_PUBLIC_IP
```

Update packages and install Docker:

```bash
sudo apt update
sudo apt install -y docker.io
sudo systemctl enable --now docker
sudo docker --version
sudo docker run --rm hello-world
```

The deployment workflow runs Docker commands through `sudo`, so adding the `ubuntu` user to the Docker group is not required.

### Open the required network ports

In Oracle Cloud Console, open:

**Compute → Instances → your instance → Primary VNIC → Subnet → Security Lists** (or the applicable Network Security Group).

Add ingress rules:

| Protocol | Destination port | Source | Purpose |
|---|---:|---|---|
| TCP | 22 | Your trusted public IP/CIDR | SSH administration and deployment |
| TCP | 80 | `0.0.0.0/0` | Public web application |

If Ubuntu UFW is enabled, allow the ports too:

```bash
sudo ufw status
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
```

Do not expose SSH to the whole internet if you can restrict it to trusted IP addresses. Do not open port 3000 publicly; Docker publishes the app on port 80.

## 5. Create the Docker Hub repository

1. Sign in at https://hub.docker.com/.
2. Create a repository named `oracle-cicd-demo`.
3. For the simplest classroom exercise, make it public.
4. Create a Docker Hub personal access token with **Read & Write** permissions.

Keep the token private. Do not put it in source code or commit it to Git.

## 6. Create the GitHub repository

1. Create a new GitHub repository, for example `oracle-cicd-demo`.
2. Extract this project ZIP on your computer.
3. Open a terminal in the extracted project directory.
4. Initialize Git and push the files:

```bash
git init
git branch -M main
git add .
git commit -m "Initial CI/CD demo project"
git remote add origin https://github.com/YOUR_GITHUB_USERNAME/oracle-cicd-demo.git
git push -u origin main
```

Replace `YOUR_GITHUB_USERNAME` with your GitHub username.

**Important:** Both workflow files (`ci.yml` and `cd.yml`) must be committed to the repository's default branch (`main` in this guide). The CD workflow listens for completion of the workflow named exactly `CI Pipeline`.

## 7. Configure GitHub Actions secrets

In the GitHub repository, open:

**Settings → Secrets and variables → Actions → New repository secret**

Create these repository secrets:

| Secret name | Value |
|---|---|
| `DOCKERHUB_USERNAME` | Your Docker Hub username |
| `DOCKERHUB_TOKEN` | Docker Hub Read & Write access token |
| `ORACLE_HOST` | Oracle VM public IP address |
| `ORACLE_USER` | Usually `ubuntu` |
| `ORACLE_SSH_KEY` | Private SSH key generated specifically for deployment |

Never commit private keys, access tokens, or passwords to the repository.

## 8. Create a dedicated SSH key for deployment

Generate a separate key pair on your **local computer**, not on the VM. This key is for GitHub Actions deployment and can be different from the key you already use for normal administration.

On Linux/macOS or Windows with OpenSSH:

```bash
ssh-keygen -t ed25519 -C "github-actions-oracle-deploy" -f oracle_deploy_key
```

When prompted for a passphrase, leave it empty for this simple GitHub Actions example. Protect the private key file carefully.

The command creates:

- `oracle_deploy_key` — private key. Add its complete contents as the GitHub secret `ORACLE_SSH_KEY`.
- `oracle_deploy_key.pub` — public key. Install this on the Oracle VM.

### Install the public key on the VM

If `ssh-copy-id` is available:

```bash
ssh-copy-id -i oracle_deploy_key.pub ubuntu@YOUR_ORACLE_PUBLIC_IP
```

Alternatively, display the public key locally:

```bash
cat oracle_deploy_key.pub
```

Copy the complete single-line output. Log in to the VM using your existing administrative SSH key and append it to `authorized_keys`:

```bash
mkdir -p ~/.ssh
chmod 700 ~/.ssh
nano ~/.ssh/authorized_keys
```

Paste the public key on a new line, save, and run:

```bash
chmod 600 ~/.ssh/authorized_keys
```

Test the new key from your local computer:

```bash
ssh -i oracle_deploy_key ubuntu@YOUR_ORACLE_PUBLIC_IP
```

Only after this test succeeds should you add the private key to GitHub Secrets.

### Add the private key to GitHub

On Linux/macOS:

```bash
cat oracle_deploy_key
```

On Windows PowerShell:

```powershell
Get-Content .\oracle_deploy_key -Raw
```

Copy the entire output, including the `BEGIN OPENSSH PRIVATE KEY` and `END OPENSSH PRIVATE KEY` lines, into the `ORACLE_SSH_KEY` secret.

Do not upload the `.pub` file as the private-key secret.

## 9. Understand and run the CI pipeline

The CI workflow is `.github/workflows/ci.yml`.
 
It runs on pushes to `main` and pull requests targeting `main`.

On a push to `main`, it:

1. Checks out the repository.
2. Sets up Node.js 22.
3. Runs the unit test using Node's built-in test runner.
4. Builds the Docker image.
5. Publishes two tags to Docker Hub:
   - `latest`
   - The full Git commit SHA.

On a pull request, the workflow runs the tests but does not publish an image.

After pushing the project, open:

**GitHub repository → Actions → CI Pipeline**

A successful run should show green check marks. Then open the Docker Hub repository and confirm that the image tags have appeared.

## 10. Understand and run the CD pipeline

The CD workflow is `.github/workflows/cd.yml`.

It listens for completion of the workflow named `CI Pipeline`. It deploys only when:

- CI concludes successfully.
- The triggering event was a push (not a pull request).
- The source branch is `main`.

The workflow uses the commit SHA from the completed CI run to pull the exact image built for that commit. It then connects to the VM over SSH and runs Docker commands remotely.

The deployment publishes:

```text
Oracle VM port 80  ->  Container port 3000
```

After CI succeeds, open:

**GitHub repository → Actions → CD Pipeline**

When CD succeeds, visit:

```text
http://YOUR_ORACLE_PUBLIC_IP
```

Expected response:

```text
Hello Students! CI/CD is working.
```

### Important GitHub Actions detail

The `workflow_run` event runs the CD workflow definition from the repository's default branch. Keep `cd.yml` committed to that branch. The workflow names must match exactly: `CI Pipeline` in `ci.yml` and in the `workflows` list in `cd.yml`.

## 11. Classroom exercise: change the application

Edit `app.js`:

```javascript
function getMessage() {
  return "Welcome to Automated DevOps Deployment!";
}
```

Commit and push:

```bash
git add .
git commit -m "Update application message"
git push
```

Ask students to watch both workflows:

1. CI runs tests.
2. CI builds and publishes a new image.
3. CD starts after successful CI completion.
4. CD connects to the Oracle VM.
5. CD pulls the image tagged with the new commit SHA.
6. CD replaces the running container.
7. Refresh the public IP and observe the updated message.

## 12. Demonstrate a CI failure

Temporarily change the expected value in `test/app.test.js` to an incorrect string:

```javascript
assert.equal(getMessage(), "This expected value is deliberately wrong.");
```

Commit and push the change.

Expected result:

- CI fails at the test step.
- The image-publishing steps are skipped.
- CD does not deploy this failed CI run.
- The previously deployed application remains running.

Restore the correct test after the demonstration.

## 13. Troubleshooting

### CI does not publish the image

Check:

- `DOCKERHUB_USERNAME` is correct.
- `DOCKERHUB_TOKEN` is valid and has Read & Write permissions.
- The CI run is a push to `main`, not just a pull request.
- The Docker Hub repository exists.

### CD workflow does not start

Check:

- Both workflow files are on the default branch.
- The CI workflow name is exactly `CI Pipeline`.
- CI completed successfully.
- The push was made to `main`.
- The GitHub Actions workflow is enabled.

### CD cannot connect to Oracle VM

Check:

- `ORACLE_HOST` contains the correct public IP.
- `ORACLE_USER` is correct (usually `ubuntu`).
- `ORACLE_SSH_KEY` contains the private key, not the public key.
- The public key is present in the VM user's `~/.ssh/authorized_keys`.
- Oracle Cloud ingress rules permit SSH from the GitHub-hosted runner.
- The VM is running and reachable.

GitHub-hosted runner source IPs can change. For a classroom demonstration, a temporary SSH rule allowing broader source IPs may be convenient, but it is less secure. Prefer a controlled runner/network arrangement for a persistent production setup.

### CD can connect but Docker commands fail

Check Docker:

```bash
sudo systemctl status docker
sudo docker ps -a
sudo docker images
```

The workflow uses `sudo docker`, so the deployment user must have permission to run sudo commands.

### Application is not accessible

On the VM:

```bash
sudo docker ps
sudo docker logs oracle-cicd-demo
sudo ss -tulpn | grep ':80'
```

Also verify that TCP port 80 is allowed in the Oracle Cloud network rules and Ubuntu firewall.

## 14. Rollback exercise

The image is tagged with the Git commit SHA. This makes it possible to deploy a previously built version.

To roll back manually on the VM:

```bash
sudo docker pull YOUR_DOCKERHUB_USERNAME/oracle-cicd-demo:PREVIOUS_COMMIT_SHA

sudo docker rm -f oracle-cicd-demo || true

sudo docker run -d \
  --name oracle-cicd-demo \
  --restart unless-stopped \
  -p 80:3000 \
  YOUR_DOCKERHUB_USERNAME/oracle-cicd-demo:PREVIOUS_COMMIT_SHA
```

Replace the username and `PREVIOUS_COMMIT_SHA` with the actual values.

## 15. Limitations and production considerations

This is a teaching/demo deployment, not a production-hardened release system.

- The CD workflow removes the existing container before starting the replacement, so a brief interruption is possible.
- If the new container fails after the old one is removed, the application may remain unavailable until recovery.
- The SSH deployment uses a third-party GitHub Action. Review and pin third-party actions to a verified full commit SHA before production use.
- Protect the `main` branch and restrict who can modify workflows or trigger deployments.
- Do not execute untrusted pull-request code with deployment secrets.
- For production, consider GitHub Environments with approval gates, restricted SSH access, health checks, automated rollback, and blue-green deployment.
- The example uses HTTP on port 80. Use HTTPS and a reverse proxy such as Nginx or Caddy for a public production service.

## 16. Suggested learning outcomes

After completing the practical, students should be able to explain:

1. The difference between Continuous Integration and Continuous Deployment.
2. How GitHub Actions workflows are triggered.
3. How automated unit testing prevents faulty code from being published.
4. How Docker images are built and stored in a container registry.
5. Why commit-SHA image tags are useful for traceability.
6. How a CD workflow connects to a remote server using SSH.
7. How a Docker container is deployed and inspected on a Linux VM.
8. How CI failures and deployment failures differ.
9. How to roll back to an earlier image version.

---

**End of classroom project guide.**
