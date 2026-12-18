import('./src/i18n.ts').then(m => console.log('ok', m.t('active'))).catch(e => console.log('ERR', e.message))
