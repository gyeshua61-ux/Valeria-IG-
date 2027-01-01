const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, Browsers } = require('@whiskeysockets/baileys');
const { Boom } = require('@hapi/boom');
const pino = require('pino');
const readline = require('readline');

// Interfaz de consola por si se ejecuta en local y se quiere emparejar por código
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const question = (text) => new Promise((resolve) => rl.question(text, resolve));

async function connectToWhatsApp() {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys');
    
    const sock = makeWASocket({
        logger: pino({ level: 'silent' }),
        printQRInTerminal: false, // Desactivamos QR para usar código de emparejamiento de 8 dígitos
        browser: Browsers.macOS('Chrome'), // Simula navegador para evitar bloqueos
        auth: state
    });

    // Si no está registrado y no tiene credenciales previas, solicitamos emparejamiento por código de 8 dígitos
    if (!sock.authState.creds.registered) {
        let phoneNumber = process.env.PHONE_NUMBER;
        
        if (!phoneNumber) {
            console.log("\n📲 ¡Railway / Nube detectado! No hay número configurado por variable de entorno.");
            phoneNumber = await question('Por favor, ingresa tu número de WhatsApp con código de país (ej. 521XXXXXXXXXX): ');
        }
        
        phoneNumber = phoneNumber.replace(/[^0-9]/g, '');
        
        // Damos un pequeño respiro antes de pedir el código
        setTimeout(async () => {
            try {
                let code = await sock.requestPairingCode(phoneNumber);
                code = code?.match(/.{1,4}/g)?.join("-") || code;
                console.log(`\n========================================`);
                console.log(`🔐 TU CÓDIGO DE EMPAREJAMIENTO DE 8 DÍGITOS:`);
                console.log(`✨   ${code}   ✨`);
                console.log(`========================================\n`);
            } catch (error) {
                console.error('Error al solicitar el código de emparejamiento:', error);
            }
        }, 3000);
    }

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect } = update;
        if (connection === 'close') {
            const shouldReconnect = (lastDisconnect.error instanceof Boom)?.output?.statusCode !== DisconnectReason.loggedOut;
            console.log('Conexión cerrada. Reconectando...', shouldReconnect);
            if (shouldReconnect) {
                connectToWhatsApp();
            }
        } else if (connection === 'open') {
            console.log('¡Bot conectado a WhatsApp exitosamente a través de Railway!');
        }
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('messages.upsert', async ({ messages }) => {
        const m = messages[0];
        if (!m.message || m.key.fromMe) return;

        const messageContent = m.message.conversation || m.message.extendedTextMessage?.text;
        const sender = m.key.remoteJid;

        if (messageContent) {
            console.log(`Mensaje recibido de ${sender}: ${messageContent}`);

            if (messageContent.toLowerCase() === 'hola') {
                await sock.sendMessage(sender, { text: '¡Hola! Soy Valeria, tu bot de WhatsApp conectado desde Railway. 🚀' });
            }
        }
    });
}

connectToWhatsApp().catch(err => console.log('Error al iniciar el bot:', err));
