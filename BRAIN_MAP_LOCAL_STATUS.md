# Brain Map local milestone

The editor saves user-specific overrides locally before synchronization. Theme positions, names, merges, and task assignments use the customization API. Changes from separate devices are reconciled by field. If both devices change the same field, the server value wins and the losing snapshot is retained locally for investigation. There is no in-app conflict recovery screen. The backup is a single snapshot and can be replaced by a later conflict.

The local retry runs while the Brain Map query is active. The app does not guarantee background synchronization while closed. Split currently creates a theme from one selected Bobble. The redesigned editor offers multi-select task moves. Rename, split, merge and task move saves passed through the redesigned editor on iPhone 17. The split removed one Bobble and two tasks from the source theme, and merging it back restored them. Simultaneous distinct edits were verified through the isolated API and the mobile reconciliation regression. The two-simulator conflict journey remains unverified.

Ask the Map uses the isolated backend lab and requires Pro access. Its production indexing and deployment requirements are documented in the backend repository. The app retains source links and displays indexing and unavailable states.
