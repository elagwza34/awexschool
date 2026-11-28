select cron.schedule('liveschool-finance-notices','*/15 * * * *','select finance.send_expiry_notices()');
