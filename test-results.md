# Test results 2026-12-24 22:59
E2E: 49/49 passed (run separately)
Commit 70c0710

## 1. Unit tests (core)
```
 Test Files  7 passed (7)
      Tests  66 passed (66)
```

## 2. API tests
```

-- Docs: https://docs.pytest.org/en/stable/how-to/capture-warnings.html
43 passed, 2 warnings in 19.56s
```

## 3. Accuracy on the answer keys: generated
```
recall 1.000  precision 0.966  (57/57 errors, 2 false alarms)
```

## 3. Accuracy on the answer keys: heldout
```
recall 1.000  precision 0.976  (83/83 errors, 2 false alarms)
```

## 3. Accuracy on published medical articles with known errors (PubMed Central)
```
recall 0.971  precision 0.601  (233/240 errors, 155 other findings)
```

## 4. PDF reading order (normalized edit distance, as OmniDocBench)
```
PASS  one-column.pdf                     edit distance 0.000
PASS  three-columns.pdf                  edit distance 0.000
PASS  title-then-two-columns.pdf         edit distance 0.000
PASS  two-columns-header-footer.pdf      edit distance 0.000
PASS  two-columns-sidebar.pdf            edit distance 0.000
PASS  two-columns.pdf                    edit distance 0.000

mean 0.000, 6/6 within 0.02
```

## 6. End to end (web app, phone and desktop, ar/en/tr, dashboard)
```
