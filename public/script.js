// Variáveis globais
let produtos = [];
let produtoEditando = null;

// Inicialização
document.addEventListener('DOMContentLoaded', function() {
    carregarProdutos();
    configurarEventos();
    verificarStatusN8n();
});

// Configurar eventos
function configurarEventos() {
    // Filtros
    document.getElementById('filtroNome').addEventListener('input', filtrarProdutos);
    document.getElementById('filtroCategoria').addEventListener('change', filtrarProdutos);
    document.getElementById('filtroUrgencia').addEventListener('change', filtrarProdutos);
    
    // Modal
    document.getElementById('modalProduto').addEventListener('hidden.bs.modal', function() {
        limparFormulario();
    });
}

// Carregar produtos do servidor
async function carregarProdutos() {
    try {
        const response = await fetch('/api/produtos');
        produtos = await response.json();
        
        atualizarEstatisticas();
        atualizarCategorias();
        renderizarProdutos();
    } catch (error) {
        console.error('Erro ao carregar produtos:', error);
        mostrarAlerta('Erro ao carregar produtos', 'danger');
    }
}

// Atualizar estatísticas
function atualizarEstatisticas() {
    const hoje = new Date();
    const umaSemana = new Date(hoje.getTime() + 7 * 24 * 60 * 60 * 1000);
    const umMes = new Date(hoje.getTime() + 30 * 24 * 60 * 60 * 1000);
    
    const vencendo7 = produtos.filter(p => {
        const validade = new Date(p.dataValidade);
        return validade <= umaSemana && validade >= hoje;
    }).length;
    
    const vencendo30 = produtos.filter(p => {
        const validade = new Date(p.dataValidade);
        return validade <= umMes && validade >= hoje;
    }).length;
    
    document.getElementById('totalProdutos').textContent = produtos.length;
    document.getElementById('vencendo7').textContent = vencendo7;
    document.getElementById('vencendo30').textContent = vencendo30;
}

// Atualizar categorias no filtro
function atualizarCategorias() {
    const categorias = [...new Set(produtos.map(p => p.categoria))].sort();
    const select = document.getElementById('filtroCategoria');
    
    // Limpar opções existentes (exceto a primeira)
    while (select.children.length > 1) {
        select.removeChild(select.lastChild);
    }
    
    // Adicionar categorias
    categorias.forEach(categoria => {
        const option = document.createElement('option');
        option.value = categoria;
        option.textContent = categoria;
        select.appendChild(option);
    });
}

// Calcular urgência do produto
function calcularUrgencia(dataValidade) {
    const hoje = new Date();
    const validade = new Date(dataValidade);
    const diasRestantes = Math.ceil((validade - hoje) / (1000 * 60 * 60 * 24));
    
    if (diasRestantes <= 7) return 'alta';
    if (diasRestantes <= 15) return 'media';
    if (diasRestantes <= 30) return 'baixa';
    return 'normal';
}

// Renderizar produtos
function renderizarProdutos() {
    const container = document.getElementById('listaProdutos');
    const filtroNome = document.getElementById('filtroNome').value.toLowerCase();
    const filtroCategoria = document.getElementById('filtroCategoria').value;
    const filtroUrgencia = document.getElementById('filtroUrgencia').value;
    
    // Filtrar produtos
    let produtosFiltrados = produtos.filter(produto => {
        const nomeMatch = produto.nome.toLowerCase().includes(filtroNome);
        const categoriaMatch = !filtroCategoria || produto.categoria === filtroCategoria;
        const urgenciaMatch = !filtroUrgencia || calcularUrgencia(produto.dataValidade) === filtroUrgencia;
        
        return nomeMatch && categoriaMatch && urgenciaMatch;
    });
    
    // Ordenar por data de validade
    produtosFiltrados.sort((a, b) => new Date(a.dataValidade) - new Date(b.dataValidade));
    
    // Renderizar
    container.innerHTML = '';
    
    if (produtosFiltrados.length === 0) {
        container.innerHTML = `
            <div class="col-12">
                <div class="text-center py-4">
                    <i class="fas fa-search fa-3x text-muted mb-3"></i>
                    <h5 class="text-muted">Nenhum produto encontrado</h5>
                    <p class="text-muted">Tente ajustar os filtros ou adicione um novo produto</p>
                </div>
            </div>
        `;
        return;
    }
    
    produtosFiltrados.forEach(produto => {
        const urgencia = calcularUrgencia(produto.dataValidade);
        const hoje = new Date();
        const validade = new Date(produto.dataValidade);
        const diasRestantes = Math.ceil((validade - hoje) / (1000 * 60 * 60 * 24));
        
        const card = document.createElement('div');
        card.className = 'col-md-6 col-lg-4 mb-3';
        card.innerHTML = `
            <div class="card card-produto urgencia-${urgencia} h-100">
                <div class="card-body">
                    <div class="d-flex justify-content-between align-items-start mb-2">
                        <h6 class="card-title mb-0">${produto.nome}</h6>
                        <div class="dropdown">
                            <button class="btn btn-sm btn-outline-secondary" data-bs-toggle="dropdown">
                                <i class="fas fa-ellipsis-v"></i>
                            </button>
                            <ul class="dropdown-menu">
                                <li><a class="dropdown-item" href="#" onclick="editarProduto('${produto.id}')">
                                    <i class="fas fa-edit me-2"></i>Editar
                                </a></li>
                                <li><a class="dropdown-item text-danger" href="#" onclick="excluirProduto('${produto.id}')">
                                    <i class="fas fa-trash me-2"></i>Excluir
                                </a></li>
                            </ul>
                        </div>
                    </div>
                    
                    <p class="text-muted mb-2">
                        <i class="fas fa-tag me-1"></i>${produto.categoria}
                    </p>
                    
                    <p class="mb-2">
                        <i class="fas fa-calendar me-1"></i>
                        <strong>${new Date(produto.dataValidade).toLocaleDateString('pt-BR')}</strong>
                    </p>
                    
                    <div class="mb-2">
                        ${diasRestantes >= 0 ? 
                            `<span class="badge bg-${urgencia === 'alta' ? 'danger' : urgencia === 'media' ? 'warning' : 'success'}">
                                ${diasRestantes} dias restantes
                            </span>` :
                            `<span class="badge bg-dark">Vencido há ${Math.abs(diasRestantes)} dias</span>`
                        }
                        ${produto.notificado ? '<span class="badge bg-info ms-1">Notificado</span>' : ''}
                    </div>
                    
                    ${produto.observacoes ? 
                        `<p class="text-muted small mb-0">
                            <i class="fas fa-sticky-note me-1"></i>${produto.observacoes}
                        </p>` : ''
                    }
                </div>
                <div class="card-footer text-muted small">
                    Cadastrado em ${new Date(produto.dataCadastro).toLocaleDateString('pt-BR')}
                </div>
            </div>
        `;
        
        container.appendChild(card);
    });
}

// Filtrar produtos
function filtrarProdutos() {
    renderizarProdutos();
}

// Limpar filtros
function limparFiltros() {
    document.getElementById('filtroNome').value = '';
    document.getElementById('filtroCategoria').value = '';
    document.getElementById('filtroUrgencia').value = '';
    renderizarProdutos();
}

// Limpar formulário
function limparFormulario() {
    document.getElementById('formProduto').reset();
    document.getElementById('produtoId').value = '';
    document.getElementById('modalTitulo').textContent = 'Novo Produto';
    produtoEditando = null;
}

// Editar produto
function editarProduto(id) {
    const produto = produtos.find(p => p.id === id);
    if (!produto) return;
    
    produtoEditando = produto;
    
    document.getElementById('produtoId').value = produto.id;
    document.getElementById('nome').value = produto.nome;
    document.getElementById('categoria').value = produto.categoria;
    document.getElementById('dataValidade').value = produto.dataValidade;
    document.getElementById('observacoes').value = produto.observacoes || '';
    document.getElementById('modalTitulo').textContent = 'Editar Produto';
    
    new bootstrap.Modal(document.getElementById('modalProduto')).show();
}

// Salvar produto
async function salvarProduto() {
    const form = document.getElementById('formProduto');
    if (!form.checkValidity()) {
        form.reportValidity();
        return;
    }
    
    const dados = {
        nome: document.getElementById('nome').value,
        categoria: document.getElementById('categoria').value || 'Geral',
        dataValidade: document.getElementById('dataValidade').value,
        observacoes: document.getElementById('observacoes').value
    };
    
    try {
        let response;
        const id = document.getElementById('produtoId').value;
        
        if (id) {
            // Editar
            response = await fetch(`/api/produtos/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(dados)
            });
        } else {
            // Criar
            response = await fetch('/api/produtos', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(dados)
            });
        }
        
        const resultado = await response.json();
        
        if (resultado.sucesso) {
            bootstrap.Modal.getInstance(document.getElementById('modalProduto')).hide();
            await carregarProdutos();
            mostrarAlerta(`Produto ${id ? 'atualizado' : 'cadastrado'} com sucesso!`, 'success');
        } else {
            mostrarAlerta(resultado.erro, 'danger');
        }
    } catch (error) {
        console.error('Erro ao salvar produto:', error);
        mostrarAlerta('Erro ao salvar produto', 'danger');
    }
}

// Excluir produto
async function excluirProduto(id) {
    if (!confirm('Tem certeza que deseja excluir este produto?')) return;
    
    try {
        const response = await fetch(`/api/produtos/${id}`, {
            method: 'DELETE'
        });
        
        const resultado = await response.json();
        
        if (resultado.sucesso) {
            await carregarProdutos();
            mostrarAlerta('Produto excluído com sucesso!', 'success');
        } else {
            mostrarAlerta(resultado.erro, 'danger');
        }
    } catch (error) {
        console.error('Erro ao excluir produto:', error);
        mostrarAlerta('Erro ao excluir produto', 'danger');
    }
}

// Verificar status do n8n
async function verificarStatusN8n() {
    try {
        const response = await fetch('/api/n8n/verificar-validades');
        const dados = await response.json();
        
        if (response.ok) {
            document.getElementById('statusN8n').innerHTML = `
                <small>✅ Ativo<br>
                ${dados.total} produtos monitorados</small>
            `;
        } else {
            document.getElementById('statusN8n').innerHTML = '<small>❌ Erro na API</small>';
        }
    } catch (error) {
        document.getElementById('statusN8n').innerHTML = '<small>⚠️ Não conectado</small>';
    }
}

// Mostrar alerta
function mostrarAlerta(mensagem, tipo) {
    const alertas = document.createElement('div');
    alertas.className = `alert alert-${tipo} alert-dismissible fade show position-fixed`;
    alertas.style.cssText = 'top: 20px; right: 20px; z-index: 9999; min-width: 300px;';
    alertas.innerHTML = `
        ${mensagem}
        <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
    `;
    
    document.body.appendChild(alertas);
    
    // Auto-remover após 5 segundos
    setTimeout(() => {
        if (alertas.parentNode) {
            alertas.remove();
        }
    }, 5000);
} 