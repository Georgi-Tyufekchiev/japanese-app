# 6A. Settings and data screens (plan section 4.6)
Own: app/settings.tsx (split sections into components/settings/*), components/{SyncCard,SettingRow (narrowly),InfoButton,Stepper}.tsx.
Sections: Reviews, Speech (voice test beside it), My words, Widgets, Sync & backups (Export, Merge, Restore, Safety copies as separate rows; the ones that replace data say so in one line), Your data, Dictionary data. Every row shows its current value or what opens. Same confirmations, progress, failure, cancel states. Never auto-run anything while testing; only the harness's disposable database.
Focused: 'backup|safetyCopies|sync|settings|speech|widget' and guards.
