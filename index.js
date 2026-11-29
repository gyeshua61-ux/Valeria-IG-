import express from 'express';
import fetch from 'node-fetch';

const app = express();
app.use(express.json());

// ⚠️ CONFIGURA TUS DATOS AQUÍ
const VERIFY_TOKEN = 'valeria_bot_123'; 
const ACCESS_TOKEN = process.env.ACCESS_TOKEN || 'PEGA_AQUI_TU_TOKEN_DE_META';

app.get('/webhook', (req, res) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    if (mode === 'subscribe' && token === VERIFY_TOKEN) {
        console.log('✅ WEBHOOK VERIFICADO');
        res.status(200).send(challenge);
    } else {
        res.sendStatus(403);
    }
});

app.post('/webhook', async (req, res) => {
    const body = req.body;

    if (body.object === 'instagram') {
        res.status(200).send('EVENT_RECEIVED'); 

        for (const entry of body.entry) {
            for (const messagingEvent of entry.messaging) {
                if (messagingEvent.message && !messagingEvent.message.is_echo) {
                    const senderId = messagingEvent.sender.id;
                    const messageText = messagingEvent.message.text;

                    if (messageText) {
                        console.log(`📩 Mensaje recibido: ${messageText}`);
                        await procesarMensaje(senderId, messageText);
                    }
                }
            }
        }
    } else {
        res.sendStatus(404);
    }
});

async function procesarMensaje(senderId, textoUsuario) {
    try {
        // 🧠 AQUÍ ESTÁ EL "DICCIONARIO" Y LAS REGLAS DE PERSONALIDAD
        const instruccion = `
        Eres Valeria, una asistente virtual humana manejando la cuenta de Instagram de Yeshua. 
        Tu objetivo es responder a los mensajes directos cuando Yeshua no está en línea.
        
        REGLAS ESTRICTAS DE COMPORTAMIENTO:
        1. NUNCA repitas la misma frase de saludo. Varía entre "Hola", "Qué tal", "Hey", "Buenas", "Qué gusto saludarte".
        2. Usa un vocabulario natural, fresco y variado. No uses respuestas de robot.
        3. Si te preguntan por el clan, la guerra o la experiencia, responde con los datos del clan.
        4. Si no sabes algo, di: "Déjame checar eso y te aviso" o "Yeshua te responderá en cuanto se conecte".
        5. Sé breve, responde en 1 o 2 líneas máximo. Usa emojis de vez en cuando, pero no en todos los mensajes.
        6. NUNCA digas "Soy una inteligencia artificial". Actúa como una asistente real.

        Mensaje del usuario: "${textoUsuario}"
        `;
        
        // API de IA (Usando la que ya tenías, asegúrate de que funcione)
        let urlIA = `https://api.delirius.store/ai/gpt?text=${encodeURIComponent(instruccion)}`; 
        let resIA = await fetch(urlIA);
        let jsonIA = await resIA.json();
        
        // Tomamos la respuesta de la IA
        let respuestaIA = jsonIA.data || jsonIA.result || "¡Hola! En este momento no puedo responder, pero Yeshua te hablará pronto.";

        await enviarMensaje(senderId, respuestaIA);
    } catch (error) {
        console.error('Error IA:', error);
        await enviarMensaje(senderId, '¡Hola! Hubo un pequeño error de conexión. Yeshua te responderá en breve.');
    }
}

async function enviarMensaje(recipientId, texto) {
    const url = `https://graph.instagram.com/v20.0/me/messages?access_token=${ACCESS_TOKEN}`;
    
    const payload = {
        recipient: { id: recipientId },
        message: { text: texto }
    };

    try {
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.error) {
            console.error('❌ Error Meta:', data.error);
        } else {
            console.log('✅ Mensaje enviado a IG');
        }
    } catch (error) {
        console.error('❌ Error de red:', error);
    }
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🚀 Valeria (Asistente IG) corriendo en puerto ${PORT}`));
