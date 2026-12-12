# Chapter 15 - EKS Deployment and CI/CD

## Overview

A production CI/CD pipeline for EKS automates the path from source code to running pods. This includes building container images, scanning for vulnerabilities, storing in ECR, and deploying with GitOps or traditional CI/CD.

---

## Full CI/CD Architecture

```
┌───────────────────────────────────────────────────────────────┐
│                         CI/CD Pipeline                        │
│                                                               │
│  ┌──────────┐   ┌──────────────┐  ┌──────────┐  ┌──────────┐  │
│  │Developer │───▶│  Source   │───▶│  CI   │───▶│  Build   │   │
│  │    │    │  (GitHub)    │    │ (Actions)│    │  (Docker)│   │
│  └──────────┘   └──────────────┘  └──────────┘  └──────────┘  │
│                                                │              │
│                                                ▼              │
│  ┌──────────┐   ┌──────────────┐  ┌──────────┐  ┌──────────┐  │
│  │   Pods   │◀───│   Argo CD   │◀───│   GitOps │  │   ECR  │  │
│  │       │    │   (GitOps)   │    │   Repo   │    │      │    │
│  └──────────┘   └──────────────┘  └──────────┘  └──────────┘  │
└───────────────────────────────────────────────────────────────┘
```

---

<div style="break-before: page; page-break-before: always;">&nbsp;</div>

## GitHub Actions CI Pipeline

```yaml
name: Build and Update GitOps

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

env:
  AWS_REGION: us-east-1
  ECR_REPOSITORY: my-app

jobs:
  build:
    runs-on: ubuntu-latest
    outputs:
      image: ${{ steps.publish.outputs.image }}
    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Configure AWS credentials
        uses: aws-actions/configure-aws-credentials@v4
        with:
          aws-access-key-id: ${{ secrets.AWS_ACCESS_KEY_ID }}
          aws-secret-access-key: ${{ secrets.AWS_SECRET_ACCESS_KEY }}
          aws-region: ${{ env.AWS_REGION }}

      - name: Login to Amazon ECR
        id: login-ecr
        uses: aws-actions/amazon-ecr-login@v2

      - name: Build, tag, and push image to ECR
        id: publish
        env:
          ECR_REGISTRY: ${{ steps.login-ecr.outputs.registry }}
          IMAGE_TAG: ${{ github.sha }}
        run: |
          docker build -t $ECR_REGISTRY/$ECR_REPOSITORY:$IMAGE_TAG .
          docker push $ECR_REGISTRY/$ECR_REPOSITORY:$IMAGE_TAG
          echo "image=$ECR_REGISTRY/$ECR_REPOSITORY:$IMAGE_TAG" >> "$GITHUB_OUTPUT"

  update-gitops:
    needs: build
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    steps:
      - name: Checkout GitOps repository
        uses: actions/checkout@v4
        with:
          repository: my-org/platform-gitops
          token: ${{ secrets.GITOPS_REPO_TOKEN }}
          path: gitops

      - name: Update the immutable image tag
        run: |
          cd gitops/apps/my-app/overlays/production
          kustomize edit set image \
            my-app=${{ needs.build.outputs.image }}

      - name: Commit and push the desired state
        run: |
          cd gitops
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git add apps/my-app/overlays/production
          git commit -m "Update my-app to ${{ github.sha }}" || exit 0
          git push
```

The application repository builds and publishes the image; it does not call
the Kubernetes CLI or hold cluster-admin credentials. Argo CD watches the GitOps
repository and reconciles the EKS cluster after the commit is merged or
approved. Use a GitHub App or another short-lived credential for
`GITOPS_REPO_TOKEN`; do not store long-lived AWS or cluster credentials in the
workflow.

---

## Image Tagging Strategies

| Strategy | Tag | Pros | Cons |
|----------|-----|------|------|
| Immutable | `git-sha` | Reproducible, traceable | No semantic versioning |
| Semantic | `v1.2.3` | Human-readable | Requires version management |
| Date-based | `2025-01-15-1030` | Easy to sort | Not unique |
| Latest | `latest` | Simple | Non-reproducible, avoid in prod |

**Best practice**: Use the full git SHA as the image tag for immutable builds. Additionally tag with a release version like `v1.2.3` for stable releases.

---

## Helm

### Chart Structure

```
my-app-chart/
├── Chart.yaml
├── values.yaml
├── templates/
│   ├── _helpers.tpl
│   ├── deployment.yaml
│   ├── service.yaml
│   ├── ingress.yaml
│   ├── configmap.yaml
│   ├── secret.yaml
│   ├── hpa.yaml
│   └── serviceaccount.yaml
└── charts/
```

### Chart.yaml

```yaml
apiVersion: v2
name: my-app
description: My application
type: application
version: 1.2.3
appVersion: "1.2.3"
dependencies:
  - name: postgresql
    version: 12.1.0
    repository: https://charts.bitnami.com/bitnami
```

### Deployment Commands

```bash
# Package chart
helm package my-app-chart

# Install chart
helm install my-app ./my-app-chart --namespace production

# Upgrade chart
helm upgrade my-app ./my-app-chart --namespace production \
  --set image.tag=v1.3.0

# Rollback
helm rollback my-app 2

# List releases
helm list -A
```

---

## Kustomize

### Structure

```
k8s/
├── base/
│   ├── deployment.yaml
│   ├── service.yaml
│   ├── configmap.yaml
│   └── kustomization.yaml
├── overlays/
│   ├── dev/
│   │   ├── kustomization.yaml
│   │   └── patch.yaml
│   └── production/
│       ├── kustomization.yaml
│       └── patch.yaml
```

### base/kustomization.yaml

```yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
resources:
  - deployment.yaml
  - service.yaml
  - configmap.yaml
commonLabels:
  app: my-app
```

### overlays/production/kustomization.yaml

```yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
bases:
  - ../../base
patchesStrategicMerge:
  - patch.yaml
images:
  - name: my-app
    newName: 123456789012.dkr.ecr.us-east-1.amazonaws.com/my-app
    newTag: v1.2.3
```

```bash
# Apply with kustomize
kubectl apply -k k8s/overlays/production
```

---

## Argo CD Integration with EKS

Argo CD is the continuous delivery controller in this GitOps workflow. Git is
the source of truth for Kubernetes manifests, Helm values, or Kustomize
overlays; Argo CD continuously compares that desired state with the live state
in EKS and reconciles drift.

### Recommended: EKS Capability for Argo CD

For new EKS clusters, use the **Argo CD capability** when it meets your
requirements. AWS runs the Argo CD service in the EKS control plane, so teams
do not install or operate Argo CD controller pods on worker nodes. AWS
Identity Center provides user authentication, while the capability role
controls access to source repositories and AWS services.

Prerequisites include:

- An EKS cluster and Kubernetes API access
- AWS Identity Center configured for Argo CD users
- An IAM capability role with only the source and deployment permissions Argo CD
  requires
- A GitOps repository containing the desired Kubernetes state

Create the capability with the AWS console, AWS CLI, or an infrastructure
provisioning tool using the
current EKS documentation for the required capability-role and Identity Center
configuration. Verify that it becomes `ACTIVE` before applying Argo CD
resources:

```bash
eksctl get capability --cluster my-cluster --region us-east-1
kubectl get crd applications.argoproj.io applicationsets.argoproj.io \
  appprojects.argoproj.io
```

The capability role alone is not application deployment authorization. Grant
the Argo CD capability the minimum Kubernetes RBAC permissions needed for each
target cluster and namespace, and register additional clusters explicitly.

### Self-managed Argo CD

Use a self-managed installation when you need custom controller settings,
pinned Argo CD components, or features not provided by the EKS capability:

```bash
kubectl create namespace argocd
kubectl apply -n argocd \
  -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml
```

Pin the manifest to a reviewed Argo CD release in production rather than
tracking `stable`.

### Application Definition

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: my-app
  namespace: argocd
spec:
  project: default
  source:
    repoURL: https://github.com/my-org/platform-gitops.git
    targetRevision: main
    path: apps/my-app/overlays/production
  destination:
    name: my-cluster
    namespace: production
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
    syncOptions:
      - CreateNamespace=true
      - PruneLast=true
```

Create the `Application` in the Argo CD namespace. For a managed Argo CD
capability, use the registered cluster name in `destination.name` when the
cluster has been registered; use `destination.server` for a self-managed
in-cluster deployment. Keep application manifests, environment overlays, and
promotion history in Git so every deployment is reviewable and reversible.

### Validate the Integration

```bash
kubectl get applications.argoproj.io -n argocd
argocd app get my-app
argocd app wait my-app --health --sync
```

If an application is `OutOfSync`, inspect the repository revision and compare
the rendered manifests before forcing a sync:

```bash
argocd app diff my-app
```

Treat manual Kubernetes CLI applies as an emergency operation and reconcile the
same change back into Git afterward.

### Deployment Strategies in Argo CD

| Strategy | Description | Use Case |
|----------|-------------|----------|
| Rolling | Default K8s strategy | General workloads |
| Blue/Green | Parallel deploys | Zero-downtime, controlled rollout |
| Canary | Gradual traffic shift | Risk reduction |
| Progressive | Argo Rollouts with analysis | Advanced monitoring |

---

## Deployment Strategies

### Rolling Update (Default)

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: my-app
spec:
  replicas: 3
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
  template:
    spec:
      containers:
        - name: my-app
          image: my-app:v1.2.3
```

### Blue/Green

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Rollout
metadata:
  name: my-app
spec:
  replicas: 3
  strategy:
    blueGreen:
      activeService: my-app-service
      previewService: my-app-preview
      autoPromotionEnabled: false
  selector:
    matchLabels:
      app: my-app
  template:
    metadata:
      labels:
        app: my-app
    spec:
      containers:
        - name: my-app
          image: my-app:v1.3.0
```

### Canary

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Rollout
metadata:
  name: my-app
spec:
  replicas: 3
  strategy:
    canary:
      steps:
        - setWeight: 10
        - pause: {duration: 5m}
        - setWeight: 50
        - pause: {duration: 5m}
        - setWeight: 100
  selector:
    matchLabels:
      app: my-app
  template:
    metadata:
      labels:
        app: my-app
    spec:
      containers:
        - name: my-app
          image: my-app:v1.4.0
```

---

## Rollback Strategy

```bash
# Kubernetes rollback
kubectl rollout undo deployment/my-app

# Helm rollback
helm rollback my-app 2

# GitOps rollback
# 1. Revert commit in Git repo
# 2. Argo CD auto-syncs to revert
# 3. Verify
kubectl rollout status deployment/my-app
```

---

## Production CI/CD Best Practices

| Area | Recommendation |
|------|----------------|
| Images | Use immutable tags, never `latest` in production |
| Security | Scan images before deploy, sign images |
| Secrets | Use Kubernetes Secrets or external secret manager |
| Deployment | Use blue/green or canary for critical apps |
| Rollback | Always have a rollback plan (previous image) |
| GitOps | Use Argo CD with EKS (prefer the managed capability where suitable) |
| Environments | Separate dev/staging/production clusters |
| IAM | Use short-lived credentials, OIDC authentication |
| Testing | Run integration tests before production deploy |

---

## References

- [GitHub Actions for EKS](https://docs.github.com/en/actions)
- [Helm](https://helm.sh/docs/)
- [Kustomize](https://kustomize.io/)
- [Argo CD](https://argo-cd.readthedocs.io/en/stable/)
- [Argo CD on Amazon EKS](https://docs.aws.amazon.com/eks/latest/userguide/argocd.html)
- [EKS Argo CD capability](https://docs.aws.amazon.com/eks/latest/userguide/create-argocd-capability.html)
- [EKS Blueprints](https://aws.github.io/aws-eks-best-practices/)
