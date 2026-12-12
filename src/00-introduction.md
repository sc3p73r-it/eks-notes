# Chapter 1 - Amazon EKS Deep-Dive

<style>
@media print {
  .chapter-head {
    padding-top: 24mm;
    margin-bottom: 10mm;
  }

  h2 + table,
  h3 + table,
  h4 + table,
  h5 + table,
  h6 + table {
    break-before: avoid;
    page-break-before: avoid;
  }

  table {
    break-inside: auto;
    page-break-inside: auto;
  }

  table tr {
    break-inside: avoid;
    page-break-inside: avoid;
  }

  h2, h3, h4, h5, h6 {
    break-after: avoid-page;
    page-break-after: avoid;
  }

  h2 + pre,
  h3 + pre,
  h4 + pre,
  h5 + pre,
  h6 + pre {
    break-before: avoid-page;
    page-break-before: avoid;
  }

  pre {
    break-inside: auto;
    page-break-inside: auto;
  }
}
</style>

## Overview

This is a comprehensive, enterprise-grade knowledge base covering Amazon EKS architecture, operations, security, and production best practices.

Each chapter follows a consistent format: **Concept → Architecture → Components → How It Works → Configuration → Example → Production Best Practices → Security → Cost → Troubleshooting → References**.

Components are categorized as **AWS-managed**, **Kubernetes-native**, **add-ons**, or **third-party**.

## Suggested Reading Order

| Order | Chapters | Topic |
|-------|----------|-------|
| 1 | Part 1 (01–02, 37) | Foundation |
| 2 | Part 2 (03, 07, 08, 25, 26, 30) | Compute, Scaling & Storage |
| 3 | Part 3 (04, 09) | Networking |
| 4 | Part 4 (05, 16, 17, 18) | Security & IAM |
| 5 | Part 5 (10–13) | Observability |
| 6 | Part 6 (14, 15, 24, 36) | CI/CD & Automation |
| 7 | Part 7 (06, 19–23, 27, 28, 31, 34) | Production Operations |
| 8 | Part 8 (29, 32, 33, 35) | Reference Material |

Use the sidebar to navigate, the Prev/Next arrows at the bottom of each chapter, and the search box to find specific topics.

---

This site is built with [md2book](https://md2book.thixpin.me/) and is hosted on GitHub Pages.
