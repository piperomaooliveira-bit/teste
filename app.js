// Variáveis globais
let streamCamera = null;
let fotoCapturada = null;
let workerTesseract = null;

// Elementos DOM
const cameraPreview = document.getElementById('cameraPreview');
const fotoCanvas = document.getElementById('fotoCanvas');
const fotoCapturadaSection = document.getElementById('fotoCapturadaSection');
const textoExtraido = document.getElementById('textoExtraido');
const tabelaHorarios = document.getElementById('tabelaHorarios');
const progresso = document.getElementById('progresso');
const btnExportar = document.getElementById('btnExportar');

// Iniciar câmera
async function iniciarCamera() {
    try {
        progresso.textContent = '🎥 Acessando câmera...';
        
        streamCamera = await navigator.mediaDevices.getUserMedia({ 
            video: { 
                facingMode: 'environment',
                width: { ideal: 1920 },
                height: { ideal: 1080 }
            }, 
            audio: false 
        });
        
        cameraPreview.srcObject = streamCamera;
        progresso.textContent = '✅ Câmera conectada! Aponte para a folha de ponto.';
        
    } catch (error) {
        console.error('Erro ao acessar câmera:', error);
        progresso.textContent = '❌ Erro: ' + error.message;
    }
}

// Capturar foto
function capturarFoto() {
    if (!streamCamera) {
        alert('Primeiro ligue a câmera!');
        return;
    }
    
    const contexto = fotoCanvas.getContext('2d');
    
    // Configurar canvas
    fotoCanvas.width = cameraPreview.videoWidth;
    fotoCanvas.height = cameraPreview.videoHeight;
    
    // Aplicar melhorias na imagem antes de processar
    contexto.drawImage(cameraPreview, 0, 0, fotoCanvas.width, fotoCanvas.height);
    
    // Aplicar filtros para melhorar OCR
    aplicarPreProcessamento(contexto, fotoCanvas.width, fotoCanvas.height);
    
    fotoCapturadaSection.style.display = 'block';
    progresso.textContent = '✅ Foto capturada! Clique em "Processar OCR"';
}

// Pré-processamento da imagem para melhorar OCR
function aplicarPreProcessamento(contexto, width, height) {
    const imageData = contexto.getImageData(0, 0, width, height);
    const data = imageData.data;
    
    // Aumentar contraste
    for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        
        // Converter para escala de cinza com melhor contraste
        const gray = 0.299 * r + 0.587 * g + 0.114 * b;
        const contrast = gray < 128 ? gray * 0.7 : gray * 1.3;
        
        const final = Math.min(255, Math.max(0, contrast));
        
        data[i] = final;     // Red
        data[i + 1] = final; // Green
        data[i + 2] = final; // Blue
    }
    
    contexto.putImageData(imageData, 0, 0);
}

// Processar foto com OCR - VERSÃO MELHORADA
async function processarFoto() {
    if (!fotoCapturada) {
        alert('Primeiro capture uma foto!');
        return;
    }
    
    try {
        progresso.textContent = '🔍 Iniciando processamento OCR...';
        textoExtraido.value = 'Processando... Aguarde.';
        
        // Criar worker do Tesseract
        workerTesseract = await Tesseract.createWorker('por', 1, {
            logger: m => {
                if (m.status === 'recognizing text') {
                    progresso.textContent = `🔍 Processando: ${Math.round(m.progress * 100)}%`;
                }
            }
        });

        // CONFIGURAÇÕES ESPECÍFICAS PARA FOLHA DE PONTO
        await workerTesseract.setParameters({
            tessedit_pageseg_mode: '6', // Bloco de texto uniforme
            tessedit_char_whitelist: '0123456789:.- EENTRADASAÍDAHM', // Caracteres permitidos
            tessedit_ocr_engine_mode: '1',
            textord_min_linesize: '0.5',
            textord_force_make_prop_words: 'F',
            edges_max_children_per_outline: '40'
        });

        // Processar imagem do canvas
        const { data } = await workerTesseract.recognize(fotoCanvas);
        
        // Mostrar resultado
        textoExtraido.value = data.text || 'Nenhum texto encontrado.';
        
        if (data.text && data.text.trim().length > 0) {
            const horariosOrganizados = organizarHorariosFolhaPonto(data.text);
            exibirTabelaHorarios(horariosOrganizados);
            progresso.textContent = `✅ Sucesso! ${horariosOrganizados.length} horários encontrados.`;
            btnExportar.style.display = 'block';
        } else {
            progresso.textContent = '❌ Nenhum texto detectado. Tente novamente com melhor iluminação.';
            tabelaHorarios.innerHTML = '<p style="color: red;">⚠️ Nenhum horário encontrado. Tente:</p><ul><li>Melhor iluminação</li><li>Foto mais nítida</li><li>Posicionamento reto</li></ul>';
        }
        
    } catch (error) {
        console.error('Erro no OCR:', error);
        progresso.textContent = '❌ Erro no processamento: ' + error.message;
        textoExtraido.value = 'Erro: ' + error.message;
    } finally {
        if (workerTesseract) {
            await workerTesseract.terminate();
        }
    }
}

// Função alternativa SIMPLIFICADA para teste
async function processarFotoSimples() {
    try {
        progresso.textContent = '🔍 Processando...';
        
        // Método mais direto
        const worker = Tesseract.createWorker();
        await worker.load();
        await worker.loadLanguage('por');
        await worker.initialize('por');
        
        // Configurações básicas
        await worker.setParameters({
            tessedit_pageseg_mode: '6'
        });
        
        const { data } = await worker.recognize(fotoCanvas);
        await worker.terminate();
        
        textoExtraido.value = data.text;
        progresso.textContent = data.text ? '✅ Texto extraído!' : '❌ Nenhum texto encontrado';
        
    } catch (error) {
        progresso.textContent = 'Erro: ' + error.message;
    }
}

// Restante das funções permanece igual...
function organizarHorariosFolhaPonto(texto) {
    if (!texto) return [];
    
    console.log('Texto para processar:', texto);
    
    // Múltiplos padrões para horários
    const padroesHorario = [
        /(\d{1,2}[:\.]\d{2})/g, // HH:MM ou HH.MM
        /(\d{1,2}\s*[:\.]\s*\d{2})/g, // Com espaços
        /(\d{2}\s*\d{2})/g, // HH MM (sem separador)
        /(\d{1,2}\s*[hH]\s*\d{2})/g // 12h30 formato
    ];
    
    let todosHorarios = [];
    
    // Tentar todos os padrões
    padroesHorario.forEach(padrao => {
        const encontrados = texto.match(padrao) || [];
        todosHorarios = todosHorarios.concat(encontrados);
    });
    
    console.log('Horários encontrados:', todosHorarios);
    
    // Limpar e formatar horários
    const horariosLimpos = todosHorarios.map(horario => {
        return horario
            .replace(/\s/g, '') // Remove espaços
            .replace(/[hH]/, ':') // Substitui h por :
            .replace(/\./, ':'); // Substitui . por :
    });
    
    // Organizar em dias
    const dias = [];
    for (let i = 0; i < horariosLimpos.length; i += 2) {
        if (i + 1 < horariosLimpos.length) {
            dias.push({
                dia: `Dia ${dias.length + 1}`,
                entrada: horariosLimpos[i],
                saida: horariosLimpos[i + 1],
                horasTrabalhadas: calcularHorasTrabalhadas(horariosLimpos[i], horariosLimpos[i + 1])
            });
        }
    }
    
    return dias;
}

function exibirTabelaHorarios(dias) {
    if (dias.length === 0) {
        tabelaHorarios.innerHTML = `
            <div style="background: #fff3cd; padding: 10px; border-radius: 5px;">
                <p>⚠️ Nenhum horário encontrado automaticamente.</p>
                <p><strong>Dicas:</strong></p>
                <ul>
                    <li>Verifique se a foto está nítida</li>
                    <li>Posicione a folha com boa iluminação</li>
                    <li>Mantenha a câmera paralela à folha</li>
                    <li>O texto extraído aparece acima ↑</li>
                </ul>
            </div>
        `;
        return;
    }
    
    let html = `<h4>📊 ${dias.length} Dias Processados</h4><table><thead><tr>`;
    html += `<th>Dia</th><th>Entrada</th><th>Saída</th><th>Horas</th></tr></thead><tbody>`;
    
    dias.forEach(dia => {
        html += `<tr><td>${dia.dia}</td><td>${dia.entrada}</td><td>${dia.saida}</td><td>${dia.horasTrabalhadas}</td></tr>`;
    });
    
    html += `</tbody></table>`;
    tabelaHorarios.innerHTML = html;
}

function calcularHorasTrabalhadas(entrada, saida) {
    try {
        const [h1, m1] = entrada.split(':').map(Number);
        const [h2, m2] = saida.split(':').map(Number);
        
        let totalMinutos = (h2 * 60 + m2) - (h1 * 60 + m1);
        if (totalMinutos > 360) totalMinutos -= 60; // Desconta almoço
        
        const horas = Math.floor(totalMinutos / 60);
        const minutos = totalMinutos % 60;
        
        return `${horas}h${minutos.toString().padStart(2, '0')}m`;
    } catch {
        return '--';
    }
}

// Funções auxiliares
function refazerFoto() {
    fotoCapturadaSection.style.display = 'none';
    progresso.textContent = '📸 Capture uma nova foto.';
}

function pararCamera() {
    if (streamCamera) {
        streamCamera.getTracks().forEach(track => track.stop());
        cameraPreview.srcObject = null;
    }
}

// Debug helper
function debugImagem() {
    if (fotoCanvas) {
        const url = fotoCanvas.toDataURL();
        const w = window.open();
        w.document.write(`<img src="${url}" style="max-width: 100%">`);
    }
}