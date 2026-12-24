# Test results 2026-12-24 17:00
Commit eae8d27

## 1. Unit tests (core)
```
 Test Files  6 passed (6)
      Tests  55 passed (55)
```

## 2. API tests
```

-- Docs: https://docs.pytest.org/en/stable/how-to/capture-warnings.html
43 passed, 2 warnings in 16.57s
```

## 3. Accuracy on the answer keys: generated
```
recall 1.000  precision 0.966  (57/57 errors, 2 false alarms)
```

## 3. Accuracy on the answer keys: heldout
```
recall 0.988  precision 0.976  (82/83 errors, 2 false alarms)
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
PASS  desktop: sign in (ar, right to left)                     4.0s  
PASS  desktop: Light check finishes                           13.6s  14s
PASS  desktop: known errors found                              0.6s  4 findings
PASS  desktop: names and references left alone                 0.0s  
PASS  desktop: export article with errors (PDF)                0.2s  2 KB
PASS  desktop: total shown                                     0.0s  الأخطاء في التقرير: 4 من أصل 4
PASS  desktop: report opens                                    2.0s  
PASS  desktop: export report (Word)                            0.9s  
PASS  desktop: close report back to review                     0.1s  
PASS  desktop: library shows the check and report versions     0.7s  نسخ التقرير: 1 |  | Word | 24‏/12‏/2026، 4:29 م
PASS  desktop: library open-plain                              5.3s  
PASS  desktop: library open-marked-file                        5.7s  
PASS  desktop: library open-report                             5.2s  
PASS  desktop: en screens have no missing words                8.9s  
PASS  desktop: tr screens have no missing words                8.8s  
PASS  desktop: ar screens have no missing words                9.0s  
PASS  mobile: sign in (ar, right to left)                      3.9s  
PASS  mobile: Light check finishes                            12.5s  13s
PASS  mobile: known errors found                               2.4s  4 findings
PASS  mobile: names and references left alone                  0.0s  
PASS  mobile: export article with errors (PDF)                 0.1s  2 KB
PASS  mobile: total shown                                      0.0s  الأخطاء في التقرير: 4 من أصل 4
PASS  mobile: report opens                                     1.9s  
PASS  mobile: export report (Word)                             0.8s  
PASS  mobile: close report back to review                      0.1s  
PASS  mobile: library shows the check and report versions      0.7s  نسخ التقرير: 1 |  | Word | 24‏/12‏/2026، 4:29 م
PASS  mobile: library open-plain                               5.2s  
PASS  mobile: library open-marked-file                         6.1s  
PASS  mobile: library open-report                              6.1s  
PASS  mobile: en screens have no missing words                 8.9s  
PASS  mobile: tr screens have no missing words                 8.7s  
PASS  mobile: ar screens have no missing words                 8.7s  
PASS  verify page answers an unknown reference                 0.2s  
PASS  dashboard signs in                                       1.3s  
PASS  no errors in the browser console                         0.0s  
35/35 passed
```

**0 step(s) failed**
