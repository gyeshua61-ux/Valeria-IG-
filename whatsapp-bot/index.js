const express = require('express');
const bodyParser = require('body-parser');

const app = express();
app.use(bodyParser.json());

const VERIFY_TOKEN = process.env.VERIFY_TOKEN;
const WHATSAPP_TOKEN = process.env.WHATSAPP_TOKEN;
const PORT = process.env.PORT || 3000;

// Set para evitar procesar mensajes duplicados por ID de mensaje
const processedMessages = new Set();

// Webhook verification (GET)
app.get('/webhook', (req, res) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    if (mode && token) {
        if (mode === 'subscribe' && token === VERIFY_TOKEN) {
            console.log('WEBHOOK_VERIFIED');
            res.status(200).send(challenge);
        } else {
            res.sendStatus(403);
        }
    } else {
        res.sendStatus(400);
    }
});

// Receive messages (POST)
app.post('/webhook', async (req, res) => {
    try {
        const body = req.body;

        if (body.object === 'whatsapp_business_account') {
            for (const entry of body.entry) {
                if (!entry.changes) continue;
                for (const change of entry.changes) {
                    const value = change.value;
                    if (!value || !value.messages) continue;

                    for (const message of value.messages) {
                        const messageId = message.id;

                        // Evitar procesar mensajes duplicados
                        if (processedMessages.has(messageId)) {
                            continue;
                        }
                        processedMessages.add(messageId);
                        // Limpiar memoria del set si crece demasiado (opcional básico)
                        if (processedMessages.size > 10000) {
                            const firstItem = processedMessages.values().next().value;
                            processedMessages.delete(firstItem);
                        }

                        const recipientPhone = message.from;
                        const messageType = message.type;

                        if (messageType === 'text') {
                            const textBody = message.text.body.trim().toLowerCase();
                            let replyText = "Lo siento, no entiendo tu mensaje. Escribe 'Hola' o 'Ayuda'.";

                            if (textBody === 'hola') {
                                replyText = "¡Hola! Bienvenido a nuestro servicio de atención. ¿En qué podemos ayudarte hoy?";
                            } else if (textBody === 'ayuda') {
                                replyText = "Comandos disponibles:\n- Hola: Saludo inicial\n- Ayuda: Muestra esta lista de comandos\n- Horario: Conoce nuestros horarios de atención";
                            } else if (textBody === 'horario') {
                                replyText = "Nuestro horario de atención es de lunes a viernes de 9:00 AM a 6:00 PM.";
                            }

                            await sendWhatsAppMessage(recipientPhone, replyText);
                        }
                    }
                }
            }
            res.status(200).send('EVENT_RECEIVED');
        } else {
            res.sendStatus(404);
        }
    } catch (error) {
        console.error('Error handling webhook POST:', error);
        res.status(500).send('Internal Server Error');
    }
});

async function sendWhatsAppMessage(to, text) {
    if (!WHATSAPP_TOKEN) {
        console.warn('WHATSAPP_TOKEN no configurado, mensaje no enviado por red.');
        return;
    }
    const fetch = (await import('node-fetch')).default;
    const url = `https://graph.facebook.com/v17.0/me/messages`; // O usar phone number ID si se prefiere

    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${WHATSAPP_TOKEN}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                messaging_product: 'whatsapp',
                to: to,
                text: { body: text }
            })
        });
        if (!response.ok) {
            const errData = await response.text();
            console.error('Error from WhatsApp API:', errData);
        }
    } catch (err) {
        console.error('Exception sending message:', err);
    }
}

app.listen(PORT, () => {
    console.log(`WhatsApp webhook server is listening on port ${PORT}`);
});

module.exports = app;
