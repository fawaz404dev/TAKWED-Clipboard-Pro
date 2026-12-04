# Database

`schema.sql` is the initial schema design baseline. Convert it into ordered migrations before application use. Test every migration on a fresh database and an older-version fixture. Never edit a released migration; add a new one.

The app uses SQLite for metadata and content-addressed files for large image blobs. Password ciphertext is never indexed. The renderer must not access SQLite directly.
