select cron.schedule('liveschool-exam-finalization','* * * * *','select academic.freeze_rosters(); select academic.finalize_due();');
select cron.schedule('liveschool-exam-reminders','*/5 * * * *','select academic.send_reminders();');
