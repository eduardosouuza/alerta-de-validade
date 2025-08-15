const https = require('https');

console.log('🚨 RESOLVENDO PROBLEMA: BOT NÃO RESPONDE NO GRUPO');
console.log('================================================\n');

// Configurações
const NUMERO_PESSOAL = '555184512105';
const API_KEY = '4852876';

function testarURL(url, descricao) {
    return new Promise((resolve) => {
        console.log(`🧪 Testando: ${descricao}`);
        console.log(`🔗 URL: ${url.substring(0, 80)}...\n`);
        
        https.get(url, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                const sucesso = data.includes('Message queued') || data.includes('Message sent');
                
                if (sucesso) {
                    console.log(`✅ ${descricao}: FUNCIONOU!`);
                    console.log('📱 Verifique seu WhatsApp!\n');
                } else {
                    console.log(`❌ ${descricao}: ERRO`);
                    console.log(`📄 Resposta: ${data}\n`);
                }
                resolve(sucesso);
            });
        }).on('error', (err) => {
            console.log(`❌ ${descricao}: ERRO DE CONEXÃO`);
            console.log(`📄 Erro: ${err.message}\n`);
            resolve(false);
        });
    });
}

async function resolverProblema() {
    console.log('🎯 DIAGNÓSTICO COMPLETO:\n');
    
    // Teste 1: Número individual (deve funcionar)
    console.log('1️⃣ TESTE INDIVIDUAL (deve funcionar):');
    const urlIndividual = `https://api.callmebot.com/whatsapp.php?phone=${NUMERO_PESSOAL}&text=🧪 TESTE INDIVIDUAL - Sistema funcionando&apikey=${API_KEY}`;
    await testarURL(urlIndividual, 'Número individual');
    
    await new Promise(resolve => setTimeout(resolve, 3000)); // Pausa 3s
    
    // Teste 2: Formatos possíveis de grupo
    console.log('2️⃣ TESTANDO FORMATOS DE GRUPO:\n');
    
    const formatosGrupo = [
        `${NUMERO_PESSOAL}@g.us`,
        `${NUMERO_PESSOAL}-1@g.us`,
        `${NUMERO_PESSOAL}-group@g.us`,
        `${NUMERO_PESSOAL}-${Date.now()}@g.us`
    ];
    
    for (let i = 0; i < formatosGrupo.length; i++) {
        const formato = formatosGrupo[i];
        console.log(`📱 Testando formato ${i+1}: ${formato}`);
        
        const urlGrupo = `https://api.callmebot.com/whatsapp.php?phone=${formato}&text=🧪 TESTE GRUPO ${i+1}&apikey=${API_KEY}`;
        await testarURL(urlGrupo, `Formato ${i+1}`);
        
        await new Promise(resolve => setTimeout(resolve, 2000)); // Pausa 2s entre testes
    }
    
    console.log('🔧 SOLUÇÕES ALTERNATIVAS:\n');
    console.log('1. ✅ Use o número individual por enquanto');
    console.log('2. 🔄 Tente criar um novo grupo menor');
    console.log('3. 📱 Teste com outro número de telefone');
    console.log('4. ⏰ CallMeBot pode estar sobrecarregado - tente mais tarde');
    console.log('5. 🤖 Use a alternativa Telegram que vou criar');
}

resolverProblema(); 