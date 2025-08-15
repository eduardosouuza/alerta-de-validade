const https = require('https');
const readline = require('readline');

console.log('🤖 ALTERNATIVA: TELEGRAM PARA GRUPOS');
console.log('===================================\n');

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

function pergunta(texto) {
    return new Promise(resolve => {
        rl.question(texto, resolve);
    });
}

async function configurarTelegram() {
    console.log('📱 TELEGRAM é mais confiável para grupos!');
    console.log('Vamos configurar como alternativa:\n');
    
    console.log('🎯 PASSO A PASSO:');
    console.log('1. Acesse: https://t.me/BotFather');
    console.log('2. Envie: /newbot');
    console.log('3. Escolha um nome: "Bot Validades"');
    console.log('4. Escolha um username: "validadesbot123" (ou outro)');
    console.log('5. Anote o TOKEN que receber\n');
    
    const botToken = await pergunta('Cole aqui o BOT TOKEN (ex: 123456:ABC...): ');
    
    if (!botToken.includes(':')) {
        console.log('❌ Token inválido! Deve ter formato: 123456:ABC...');
        rl.close();
        return;
    }
    
    console.log('\n🔧 Agora vamos obter o CHAT ID:');
    console.log('1. Adicione seu bot ao grupo Telegram');
    console.log('2. No grupo, envie: /start');
    console.log('3. Vou verificar automaticamente...\n');
    
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    // Buscar updates para obter chat ID
    try {
        const updatesUrl = `https://api.telegram.org/bot${botToken}/getUpdates`;
        
        https.get(updatesUrl, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    const response = JSON.parse(data);
                    
                    if (response.ok && response.result.length > 0) {
                        console.log('✅ Grupos/chats encontrados:\n');
                        
                        response.result.forEach((update, index) => {
                            const chat = update.message?.chat;
                            if (chat) {
                                console.log(`${index + 1}. Tipo: ${chat.type}`);
                                console.log(`   Nome: ${chat.title || chat.first_name || 'N/A'}`);
                                console.log(`   Chat ID: ${chat.id}`);
                                console.log('');
                            }
                        });
                        
                        perguntarChatId(botToken);
                    } else {
                        console.log('⚠️  Nenhuma mensagem encontrada ainda.');
                        console.log('💡 Envie /start no grupo e tente novamente.\n');
                        perguntarChatId(botToken);
                    }
                } catch (error) {
                    console.log('❌ Erro ao processar resposta');
                    perguntarChatId(botToken);
                }
            });
        }).on('error', () => {
            console.log('❌ Erro de conexão');
            perguntarChatId(botToken);
        });
    } catch (error) {
        perguntarChatId(botToken);
    }
}

async function perguntarChatId(botToken) {
    const chatId = await pergunta('Digite o CHAT ID do grupo (número negativo): ');
    
    if (!chatId.startsWith('-')) {
        console.log('⚠️  Chat ID de grupo deve ser negativo (ex: -123456789)');
    }
    
    // Teste o Telegram
    console.log('\n🧪 Testando Telegram...');
    
    const mensagemTeste = `🤖 TELEGRAM FUNCIONANDO!\n\n✅ Bot configurado com sucesso!\n🏷️ Token: ${botToken.substring(0, 10)}...\n📱 Chat ID: ${chatId}\n\n⏰ Teste: ${new Date().toLocaleString('pt-BR')}`;
    
    const telegramUrl = `https://api.telegram.org/bot${botToken}/sendMessage?chat_id=${chatId}&text=${encodeURIComponent(mensagemTeste)}`;
    
    https.get(telegramUrl, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
            try {
                const response = JSON.parse(data);
                
                if (response.ok) {
                    console.log('🎉 SUCESSO! Telegram funcionando!');
                    console.log('📱 Verifique o grupo Telegram!');
                    
                    // Salvar configuração
                    salvarConfigTelegram(botToken, chatId);
                } else {
                    console.log('❌ Erro:', response.description);
                }
            } catch (error) {
                console.log('❌ Erro ao processar resposta:', data);
            }
            
            rl.close();
        });
    }).on('error', (err) => {
        console.log('❌ Erro de conexão:', err.message);
        rl.close();
    });
}

function salvarConfigTelegram(botToken, chatId) {
    const fs = require('fs');
    const path = require('path');
    
    const config = {
        telegram: {
            botToken: botToken,
            chatId: chatId,
            ativo: true
        },
        whatsapp: {
            telefone: '555184512105',
            apiKey: '4852876',
            ativo: true
        }
    };
    
    try {
        fs.writeFileSync(path.join(__dirname, 'config-completa.json'), JSON.stringify(config, null, 2));
        console.log('\n✅ Configuração salva em config-completa.json');
        console.log('🔧 Sistema agora usará WhatsApp E Telegram!');
    } catch (error) {
        console.log('❌ Erro ao salvar:', error.message);
    }
}

console.log('🚀 Vamos configurar o Telegram como backup!');
console.log('É MUITO mais confiável para grupos!\n');

configurarTelegram(); 