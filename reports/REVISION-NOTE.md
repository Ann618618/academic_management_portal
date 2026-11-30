# Evidence provenance

The optimization-report files and benchmark-results JSON/CSV were produced by the original group on 2026-11-21 with SQLite 3.51.0. They are retained unchanged. They measure the original SQL workload and six secondary indexes, not end-to-end latency of this revision.

`scripts/benchmark.py` now reads the archived original `database/benchmark-baseline.sql` to preserve that experimental schema. Run it only when intentionally repeating the historical experiment; it overwrites the report data. Python 3 is needed for that optional experiment. The new correctness tests use Node.js and do not need Python.

The revision adds stricter validation, a partial unique index and serialized HTTP handlers. The old timings must not be presented as timings of the revised application. Fresh performance and multi-process load evaluation remain future work.
