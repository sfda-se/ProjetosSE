#!/usr/bin/env python3
"""
Atualiza os dados do mapa a partir das planilhas da pasta fonte/.

Uso (na pasta raiz do repositório):
    pip install openpyxl
    python3 scripts/atualizar_dados.py

Entradas (pasta fonte/):
    programas-mda-sergipe.xlsx   projetos (aba "Atualização processos"), Proinf, PAA e Fomento por município, territórios
    politicas-municipais.xlsx    Garantia-Safra, Pronaf, PAA, Fomento, Proagro, PNCF (contratos) e assentamentos do Incra
    pncf-assentamentos.xlsx      assentamentos e comunidades do Crédito Fundiário (PNCF), com cultura/criação
    assentamentos-sigef-se.geojson  perímetros dos assentamentos no SIGEF/Incra
    projetos.json                textos curados de cada projeto e municípios atendidos (editar aqui para incluir projeto)
    centroides.json              posição dos marcadores (opcional; o que faltar é calculado pela malha)

Saídas (pasta data/):
    projetos.js, politicas.js, assentamentos-geojson.js, meta.js, projetos-por-municipio.json

O script confere nomes de município, totais e duplicidades. Se houver erro, ele avisa e NÃO grava os arquivos.
"""
import datetime
import json
import re
import sys
import unicodedata
from collections import defaultdict
from pathlib import Path

try:
    import openpyxl
except ImportError:
    sys.exit("Instale a biblioteca openpyxl:  pip install openpyxl")

RAIZ = Path(__file__).resolve().parent.parent
FONTE = RAIZ / "fonte"
DATA = RAIZ / "data"
ANO_REF = 2025  # último ano completo usado para comparar municípios

erros, avisos = [], []


def erro(m):
    erros.append(m)


def aviso(m):
    avisos.append(m)


def norm(t):
    return unicodedata.normalize("NFD", str(t)).encode("ascii", "ignore").decode().lower().strip()


def brl(v):
    return "R$ " + f"{v:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


def clean(v, nd=2):
    if v is None:
        return None
    if isinstance(v, str):
        return v
    f = float(v)
    if f != f:
        return None
    return int(f) if f.is_integer() else round(f, nd)


def data_br(v):
    return v.strftime("%d/%m/%Y") if isinstance(v, (datetime.datetime, datetime.date)) else v


def tabela(ws, cabecalho=1):
    """Lê uma aba como lista de dicionários, usando a linha de cabeçalho."""
    linhas = list(ws.iter_rows(values_only=True))
    cab = linhas[cabecalho - 1]
    return [dict(zip(cab, l)) for l in linhas[cabecalho:] if any(v is not None for v in l)]


def abrir(nome):
    caminho = FONTE / nome
    if not caminho.exists():
        sys.exit(f"Arquivo não encontrado: {caminho}")
    return openpyxl.load_workbook(caminho, data_only=True)


def ler_js(caminho, var):
    t = caminho.read_text(encoding="utf-8")
    return json.loads(t[t.index("{"): t.rindex("}") + 1])


def gravar_js(caminho, var, obj):
    caminho.write_text(f"window.{var} = " + json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")


# ------------------------------------------------------------------ malha
geo = ler_js(DATA / "municipios-geojson.js", "MUNICIPIOS_GEOJSON")
cd2nm = {str(f["properties"]["CD_MUN"]): f["properties"]["NM_MUN"] for f in geo["features"]}
cd6 = {k[:6]: v for k, v in cd2nm.items()}
NM = set(cd2nm.values())
nm_norm = {norm(n): n for n in NM}
if len(NM) != 75:
    erro(f"A malha deveria ter 75 municípios e tem {len(NM)}.")

# ------------------------------------------------------------------ políticas (planilha de séries)
wp = abrir("politicas-municipais.xlsx")


def serie(aba, colunas, renomear=None):
    saida = defaultdict(list)
    for r in sorted(tabela(wp[aba]), key=lambda r: (r["CD_MUN"], r.get("ano") or 0)):
        nome = cd2nm.get(str(r["CD_MUN"]))
        if nome is None:
            erro(f"{aba}: código de município desconhecido {r['CD_MUN']}")
            continue
        saida[nome].append({k: (r[c] if isinstance(r[c], str) else clean(r[c])) for k, c in colunas.items()})
    return saida


gs = serie("Garantia-Safra", dict(ano="ano", meses="meses_com_pagamento", benef="beneficiarios_max_mes", valor="valor_R$"))
pr = serie("Pronaf", dict(ano="ano", qa="qtde_pronaf_A_reforma", qb="qtde_pronaf_B", qo="qtde_pronaf_outros", q="qtde_pronaf",
                          va="valor_pronaf_A_reforma", vb="valor_pronaf_B", vo="valor_pronaf_outros", v="valor_pronaf", vf="valor_nao_pronaf"))
pa = serie("PAA", dict(ano="ano", ad="aderido", agr="agricultores_total", v="valor_total_R$", leite_l="leite_litros", cds_kg="CDS_total_kg"))
fo = serie("Fomento Rural", dict(ano="ano", novas="familias_novas_no_ano", acum="familias_acumulado", rec="recursos_R$"))
ag = serie("Proagro", dict(ano="ano", c="contratos", ha="area_ha", v="valor_amparado", s="sinistros_deferidos", vd="valor_deferido"))
pn = serie("PNCF", dict(ano="ano", linha="linha", c="contratos", v="valor_R$"))

assent_lista = defaultdict(list)
for r in sorted(tabela(wp["Assentamentos lista"]), key=lambda r: (r["CD_MUN"], r["projeto"])):
    assent_lista[cd2nm[str(r["CD_MUN"])]].append(dict(cod=r["codigo"], nome=r["projeto"], tipo=r["tipo"], fase=r["fase"], data=r["data"],
                                                      ano=clean(r["ano_criacao"]), cap=clean(r["capacidade"]), ha=clean(r["area_ha"])))
assent_mun, alto = {}, {}
for r in tabela(wp["Assentamentos municipio"]):
    n = cd2nm[str(r["CD_MUN"])]
    assent_mun[n] = dict(n=clean(r["projetos"]), cap=clean(r["capacidade_familias"]), ha=clean(r["area_ha"]), de=clean(r["primeiro_ano"]), ate=clean(r["ultimo_ano"]))
    alto[n] = r["alto_sertao"] == "Sim"

leia = tabela(wp["Leia-me"])
meta_pol = {r["aba"]: dict(politica=r["politica"], fonte=r["fonte"], periodo=r["periodo"], obs=r["observacoes"]) for r in leia if r["aba"] != "(não incluída)"}
meta_pol["CAF"] = dict(politica="CAF", fonte="MDA, Departamento de Cadastro Nacional da Agricultura Familiar (DCAF)", periodo="-",
                       obs=[r for r in leia if r["aba"] == "(não incluída)"][0]["observacoes"])

# ------------------------------------------------------------------ planilha de programas
wg = abrir("programas-mda-sergipe.xlsx")


def secoes(aba):
    """Tabelas por município da aba (várias seções, cada uma iniciada por 'Código IBGE')."""
    out, cab = [], None
    for r in wg[aba].iter_rows(values_only=True):
        if r[0] == "Código IBGE":
            cab = [int(re.match(r"\d{4}", str(h)).group()) if h and re.match(r"\d{4}", str(h)) else None for h in r]
            out.append({})
        elif r[0] and str(r[0]).isdigit() and len(str(r[0])) == 6 and cab:
            out[-1][str(r[0])] = {cab[i]: r[i] for i in range(3, len(r)) if cab[i]}
    return out


paa_agr, paa_val = secoes("PAA por município")
fo_fam, fo_mul, fo_rec = secoes("Fomento Rural por município")

terr_cod = {}
for aba in ("PAA por município", "Fomento Rural por município"):
    for r in wg[aba].iter_rows(values_only=True):
        if r[0] and str(r[0]).isdigit() and len(str(r[0])) == 6:
            terr_cod.setdefault(str(r[0]), r[2])
TERR = {cd6[k]: v for k, v in terr_cod.items() if k in cd6}
# municípios que as listas do Proinf (PDF/planilha) classificam e a aba de PAA não traz
TERR.setdefault("Malhada dos Bois", "Baixo São Francisco")
TERR.setdefault("Muribeca", "Baixo São Francisco")

# Proinf
CAB_T = ("Alto Sertão", "Baixo São Francisco", "Sertão Ocidental", "Sul Sergipano")
PROP_FIX = {
    "COOPERATIVA DOS PRODUTORES DE FARINHA DE MANDIOCA DO MUNICIPIO DE CAMPO DO BRITO LTDA": "Cooperativa dos Produtores de Farinha de Mandioca do Município de Campo do Brito Ltda",
    "ACAO SOCIAL DA DIOCESE DE PROPRIA": "Ação Social da Diocese de Propriá",
    "INSTITUTO DE COOPERACAO PARA O DESENVOLVIMENTO RURAL SUSTENTAVEL": "Instituto de Cooperação para o Desenvolvimento Rural Sustentável",
    "ASSOCIACAO COMUNITARIA UNIAO DOS ESTUDANTES E AGRICULTORES DO ESTADO DE SERGIPE": "Associação Comunitária União dos Estudantes e Agricultores do Estado de Sergipe",
}


def frase(t):
    if not t:
        return t
    t = t.strip()
    if sum(c.isupper() for c in t) > 0.6 * sum(c.isalpha() for c in t):
        t = t.lower()
        t = t[0].upper() + t[1:]
        for m in sorted(NM, key=len, reverse=True):
            t = re.sub(r"\b" + re.escape(m.lower()) + r"\b", m, t)
        t = t.replace("sergipe", "Sergipe").replace("são francisco", "São Francisco")
    return t.replace("Aquisiçaõ", "Aquisição")


def nome_proprio(t):
    return " ".join(w.capitalize() if w.lower() not in ("de", "da", "do", "dos") else w.lower() for w in t.split())


proinf, proinf_total = defaultdict(list), None
for r in wg["Proinf por território"].iter_rows(values_only=True):
    if r[0] == "Total Sergipe":
        proinf_total = (r[1], r[2])
    if r[0] in CAB_T and isinstance(r[1], int) and 2000 < r[1] < 2030 and r[5]:
        m = nm_norm.get(norm(r[5]))
        if m is None and norm(r[5]) == "amparo de sao francisco":
            m = "Amparo do São Francisco"
        if m is None:
            erro(f"Proinf: município não encontrado na malha: {r[5]}")
            continue
        prop = ("Prefeitura de " + m) if norm(r[3] or "").startswith("municipio de") else PROP_FIX.get(r[3], r[3])
        parl = nome_proprio(r[7]) if r[7] and r[7] != "–" else None
        proinf[m].append(dict(ano=r[1], conv=str(r[2]), prop=prop, objeto=frase(r[4]), v=r[6], parl=parl, terr=r[0], obs=r[8]))
for m in proinf:
    proinf[m].sort(key=lambda x: (x["ano"], x["conv"]))

# Processos (enriquecimento dos projetos)
ws = wg["Atualização processos"]
cab = [c.value for c in ws[4]]
PROC = {}
for r in ws.iter_rows(min_row=5, values_only=True):
    if r[2] and r[0] and re.match(r"\d", str(r[0])):
        PROC[str(r[0]).strip()] = {k: data_br(v) for k, v in zip(cab, r)}
# linhas sem número de processo são casadas pelo nome do projeto
PROC_NOME = {r[2].strip(): {k: data_br(v) for k, v in zip(cab, r)} for r in ws.iter_rows(min_row=5, values_only=True)
             if r[2] and not r[0] and r[4] not in (None,)}


def enriquecer(p, row):
    g = lambda k: row.get(k)
    p["orgao"] = g("ÓRGÃO RESPONSÁVEL") if g("ÓRGÃO RESPONSÁVEL") != "Não identificado" else None
    p["estagio"] = g("ESTÁGIO") if g("ESTÁGIO") != "Não informado" else None
    p["vig_ini"] = g("INÍCIO DA VIGÊNCIA")
    p["vig_fim"] = g("FIM DA VIGÊNCIA")
    p["situacao_vig"] = g("SITUAÇÃO DA VIGÊNCIA") if g("SITUAÇÃO DA VIGÊNCIA") != "Sem data" else None
    p["nota_valores"] = g("NOTA SOBRE VALORES E PRAZOS")
    p["valor_nacional"] = brl(g("VALOR NACIONAL (R$)")) if g("VALOR NACIONAL (R$)") else None
    p["valor_se"] = brl(g("VALOR EM SERGIPE (R$)")) if g("VALOR EM SERGIPE (R$)") else None
    sem_atuacao = g("TIPO DE ATUAÇÃO DA SFDA-SE") == "Sem atuação registrada"
    p["papel_sfda"] = None if sem_atuacao else g("PAPEL DA SFDA-SE (DETALHE)")
    p["atuacao_sfda"] = None if sem_atuacao else g("TIPO DE ATUAÇÃO DA SFDA-SE")
    p["territorios"] = g("TERRITÓRIOS")


# ------------------------------------------------------------------ PNCF (assentamentos e comunidades)
ALIAS = {"monte alegre": "Monte Alegre de Sergipe", "caninde de s. francisco": "Canindé de São Francisco",
         "caninde do sao francisco": "Canindé de São Francisco", "itaporanda d'ajuda": "Itaporanga d'Ajuda",
         "santa luzina do itanhy": "Santa Luzia do Itanhy"}
pncf_com, vistos = defaultdict(list), set()
wn = abrir("pncf-assentamentos.xlsx").active
n_lin = n_dup = 0
for r in wn.iter_rows(min_row=2, values_only=True):
    if not r[0] or not r[1]:
        continue
    n_lin += 1
    m = nm_norm.get(norm(r[1])) or ALIAS.get(norm(r[1]))
    if m is None:
        erro(f"PNCF: cidade não encontrada na malha: {r[1]!r} (acrescente em ALIAS no script)")
        continue
    chave = (norm(r[0]), m)
    if chave in vistos:
        n_dup += 1
        continue
    vistos.add(chave)
    pncf_com[m].append(dict(nome=str(r[0]).strip(), cultura=(str(r[2]).strip() if r[2] else None)))
for m in pncf_com:
    pncf_com[m].sort(key=lambda x: norm(x["nome"]))
if n_dup:
    aviso(f"PNCF: {n_dup} linha(s) repetida(s) na planilha foram descartadas.")

# ------------------------------------------------------------------ montar políticas
dados = {}
for nome in sorted(NM):
    cod = next(k for k, v in cd6.items() if v == nome)
    paa = {r["ano"]: r for r in pa.get(nome, [])}
    for ano in (2011, 2026):  # anos que a planilha de programas acrescenta ou corrige
        a = (paa_agr.get(cod) or {}).get(ano)
        v = (paa_val.get(cod) or {}).get(ano)
        if a is None and v is None:
            continue
        linha = paa.get(ano) or {"ano": ano, "ad": None, "agr": None, "v": None, "leite_l": None, "cds_kg": None}
        linha["agr"] = a if a is not None else 0
        linha["v"] = round(v, 2) if v is not None else 0
        paa[ano] = linha
    fom = {r["ano"]: r for r in fo.get(nome, [])}
    for ano, v in (fo_mul.get(cod) or {}).items():
        if ano in fom:
            fom[ano]["mul"] = v
        elif v:
            fom[ano] = {"ano": ano, "novas": None, "acum": None, "rec": None, "mul": v}
    dados[nome] = dict(alto=alto[nome], territorio=TERR.get(nome), gs=gs.get(nome, []), pronaf=pr.get(nome, []),
                       paa=[paa[k] for k in sorted(paa)], fomento=[fom[k] for k in sorted(fom)], proagro=ag.get(nome, []),
                       pncf=pn.get(nome, []), pncf_com=pncf_com.get(nome, []), proinf=proinf.get(nome, []),
                       assent=dict(assent_mun[nome], lista=assent_lista.get(nome, [])))

meta_pol["PAA"].update(periodo="2011 a 2026 (2026 até outubro)", fonte="MDS, VIS DATA 3 (SAGICAD), Programa de Aquisição de Alimentos, download de 21/12/2026")
meta_pol["Fomento Rural"]["obs"] += " A coluna de mulheres mostra as famílias beneficiárias com mulheres como responsáveis familiares."
meta_pol["Proinf"] = dict(politica="Proinf", fonte="MDA, listas de projetos do Proinf por território informadas pela SFDA-SE em dezembro de 2026", periodo="2009 a 2020",
                          obs="Repasse da União, sem contrapartida, em valores da época (sem correção). Os convênios eram executados, na maioria, pelas prefeituras.")
meta_pol["PNCF"]["obs"] = (meta_pol["PNCF"]["obs"] or "") + " A lista de comunidades vem da planilha de assentamentos do PNCF da SFDA-SE, que cobre mais municípios do que a série de contratos do Banco Central."
meta_pol["PNCF-comunidades"] = dict(politica="PNCF", fonte="Planilha \"Assentamento do PNCF\" da SFDA-SE (sem data de referência informada)", periodo="-",
                                    obs="Relação de assentamentos e comunidades do Crédito Fundiário com a principal cultura ou criação de cada um.")


# ------------------------------------------------------------------ assentamentos criados por portaria (ainda fora da relação do Incra)
PORT_ASS = []
_pf = FONTE / "assentamentos-portarias.json"
if _pf.exists():
    PORT_ASS = json.loads(_pf.read_text(encoding="utf-8"))["projetos"]
    _cods = {x["cod"] for d in dados.values() for x in d["assent"]["lista"]}
    for p_ in PORT_ASS:
        if p_["municipio"] not in NM:
            erro(f"Portaria de assentamento com município fora da malha: {p_['municipio']}")
            continue
        if p_["cod"] in _cods:
            erro(f"Assentamento {p_['cod']} ({p_['nome']}) já consta na relação do Incra: remova-o de assentamentos-portarias.json")
            continue
        a_ = dados[p_["municipio"]]["assent"]
        ano_ = int(p_["data"][-4:])
        a_["lista"].append(dict(cod=p_["cod"], nome=p_["nome"], tipo=p_["tipo"], fase=p_["fase"], data=p_["data"], ano=ano_,
                                cap=p_["cap"], ha=p_["ha"], ato=p_["ato"], ato_texto=p_["ato_texto"], processo=p_.get("processo"), obs=p_.get("obs")))
        a_["lista"].sort(key=lambda x: x["nome"])
        a_["n"] += 1
        a_["cap"] += p_["cap"]
        a_["ha"] = round(a_["ha"] + p_["ha"], 2)
        a_["de"] = min(a_["de"] or ano_, ano_)
        a_["ate"] = max(a_["ate"] or ano_, ano_)
    if PORT_ASS:
        aviso(f"{len(PORT_ASS)} assentamento(s) criado(s) por portaria somados à relação do Incra (fonte/assentamentos-portarias.json).")

# ------------------------------------------------------------------ territórios quilombolas (portarias do Incra)
_qf = FONTE / "territorios-quilombolas.json"
for d_ in dados.values():
    d_["quilombola"] = []
if _qf.exists():
    for q_ in json.loads(_qf.read_text(encoding="utf-8"))["territorios"]:
        for m_ in q_["municipios"]:
            if m_ not in NM:
                erro(f"Território quilombola com município fora da malha: {m_} ({q_['nome']})")
                continue
            dados[m_]["quilombola"].append({k: q_[k] for k in ("nome", "situacao", "ha", "ato", "data", "processo", "ato_texto", "obs", "familias", "sipra", "ato_terras", "ato_terras_texto")} | {"municipios": q_["municipios"]})
meta_pol["Quilombolas"] = dict(politica="Territórios quilombolas", fonte="Portarias do Incra de reconhecimento e declaração de terras de comunidades remanescentes de quilombos, publicadas no Diário Oficial da União",
                               periodo="2017 a 2026", obs="Inclui as terras declaradas em 2017 (Desterro, Forte e Catuabo), as famílias reconhecidas pelo Incra em 2018 e 2019 em 17 comunidades (planilhas de portarias do DOU) e o território Alagamar (2026). A relação pode estar incompleta: atos publicados na Seção 3 do DOU não foram consultados. A área é a total do território, que pode abranger mais de um município.")

# ------------------------------------------------------------------ CAF (Relatório Mensal do DCAF/MDA)
_cf = FONTE / "caf-sergipe.json"
for d_ in dados.values():
    d_["caf"] = None
if _cf.exists():
    caf_j = json.loads(_cf.read_text(encoding="utf-8"))
    vistos_ = set()
    for c_ in caf_j["municipios"]:
        nome_ = cd2nm.get(c_["ibge"])
        if not nome_:
            erro(f"CAF: código IBGE {c_['ibge']} ({c_['nome']}) não está na malha.")
            continue
        vistos_.add(nome_)
        if not (c_["pf"] == c_["carac_total"] == c_["ativ_total"]):
            aviso(f"CAF {nome_}: total de pessoas físicas difere entre as abas (Geral {c_['pf']}, Caracterização {c_['carac_total']}, Atividade {c_['ativ_total']}). Usado o total da aba Geral.")
        dados[nome_]["caf"] = dict(
            pf=c_["pf"], urbano=c_["urbano"], periurbano=c_["periurbano"], rural=c_["rural"],
            pnra=c_["pnra"], pncf=c_["pncf"], quilombola=c_["quilombola"], indigena=c_["indigena"], outros=c_["outros_povos"], demais=c_["demais"],
            agro=c_["agro"], aqui=c_["aquicultura"], silv=c_["silvicultura"], extr=c_["extrativista"], pesca=c_["pesca"],
            mulheres=c_["mulheres"], homens=c_["homens"], jov_m=c_.get("jovens_mulheres", 0), jov_h=c_.get("jovens_homens", 0),
            pj=c_["pj"], emp=c_["emp_familiares"],
            ents=[dict(tipo=e["tipo"], cnpj=e["cnpj"], nome=e["nome"], com=e["com_caf"], sem=e["sem_caf"], total=e["total"], fem=e["fem"], masc=e["masc"]) for e in c_["entidades"]])
    falt_ = sorted(NM - vistos_)
    if falt_:
        erro(f"CAF: municípios sem dados na planilha: {', '.join(falt_)}")
    meta_pol["CAF"] = dict(politica="CAF", fonte=caf_j["fonte"], periodo=f"situação em {caf_j['extraido_em']}",
        obs="Contagem de CAFs de pessoa física (uma por unidade familiar de produção agrária, UFPA) e de pessoa jurídica (associações, cooperativas e empreendimentos familiares). Os números refletem o cadastro na data da extração. Empreendimentos familiares não são nomeados, só contados.")
    meta_pol["CAF"]["extraido_em"] = caf_j["extraido_em"]
else:
    aviso("fonte/caf-sergipe.json não encontrado: o bloco do CAF não será gerado (use scripts/extrair_caf.py).")

# ------------------------------------------------------------------ perímetros dos assentamentos (SIGEF/Incra)
sigef = json.loads((FONTE / "assentamentos-sigef-se.geojson").read_text(encoding="utf-8"))
lista_por_cod = {x["cod"]: (n, x) for n, d in dados.items() for x in d["assent"]["lista"]}
cods_vistos = set()
for f in sigef["features"]:
    pr = f["properties"]
    if pr["municipio"] not in NM:
        erro(f"Perímetro SIGEF com município fora da malha: {pr['municipio']} ({pr['nome']})")
    cod = pr.get("cod")
    if cod in cods_vistos:
        erro(f"Código de assentamento repetido nos perímetros: {cod}")
    cods_vistos.add(cod)
    if cod in lista_por_cod:
        n, x = lista_por_cod[cod]
        if n != pr["municipio"]:
            aviso(f"Perímetro {cod} ({pr['nome']}): município do SIGEF ({pr['municipio']}) difere da relação do Incra ({n})")
        x["perim"] = True
        x["status"] = pr["status"]
        x["ha_mapa"] = pr["ha_mapa"]
    else:
        aviso(f"Perímetro do SIGEF sem correspondência na relação do Incra: {pr['nome']} ({pr['municipio']}, cód. {cod})")
n_perim = sum(1 for _, x in lista_por_cod.values() if x.get("perim"))
for n, d in dados.items():
    d["assent"]["perim"] = sum(1 for x in d["assent"]["lista"] if x.get("perim"))
if PORT_ASS:
    meta_pol["Assentamentos lista"]["periodo"] = "projetos criados de 1982 a %d (os mais recentes vêm de portarias)" % max(int(x["data"][-4:]) for x in PORT_ASS)
meta_pol["Assentamentos-portarias"] = dict(politica="Assentamentos", fonte="Portarias de criação de projetos de assentamento publicadas pelo Incra no Diário Oficial da União", periodo="a partir de 2026",
                                            obs="Projetos criados depois da relação de projetos do Incra usada na planilha. A área é a estimada na portaria.")
meta_pol["Assentamentos-SIGEF"] = dict(politica="Assentamentos", fonte="Incra, camada \"Sigef - todas parcelas\" e relação de projetos de reforma agrária da SR-SE (script em R da SFDA-SE)",
                                       periodo="-", obs="Perímetro de cada projeto, sem os lotes, simplificado com tolerância de 15 m. O SIGEF só tem os projetos com perímetro certificado ou em certificação, por isso nem todo assentamento da relação aparece desenhado.")

# ------------------------------------------------------------------ projetos
src = json.loads((FONTE / "projetos.json").read_text(encoding="utf-8"))
cent_fonte = json.loads((FONTE / "centroides.json").read_text(encoding="utf-8")) if (FONTE / "centroides.json").exists() else {}

TEMAS = [
    ("Mulheres rurais", r"mulher|margarida|jandaíra|quintais"),
    ("Cooperativismo e associativismo", r"cooperativ|associaç|associações|empreendimentos solid|coopera mais|mais gestão"),
    ("ATER e formação", r"\bATER\b|assistência técnica|residência profissional|formação"),
    ("Sementes e agrobiodiversidade", r"semente|agrobiodiversidade"),
    ("Comercialização e feiras", r"comercializa|feira|mercado|abastecimento|consumo"),
    ("Segurança alimentar", r"segurança alimentar|distribuição de alimentos|cestas|terra à mesa"),
    ("Documentação e cidadania", r"documenta|cidadania"),
    ("Agroecologia e agricultura urbana", r"agroecol|urbana"),
    ("Reforma agrária e assentamentos", r"reforma agrária|assentament"),
    ("Povos e comunidades tradicionais", r"quilomb|tradicion|pescador|marisqueir"),
    ("Clima e semiárido", r"clim|semiárid|semi-árid|dom hélder|bem viver|garantia-safra"),
    ("Cadeia do leite", r"\bleite\b|bovinocultura"),
    ("Agroindústria e inclusão sanitária", r"sanitári|agroindústri|certifica"),
    ("Infraestrutura e equipamentos", r"veículo|equipamento|patrulha|maquinário"),
]


def temas_de(p):
    t = (p["nome"] + " " + (p.get("objeto") or "")[:350]).lower()
    return [n for n, rx in TEMAS if re.search(rx, t, re.I)]


projetos, vistos_p = {}, set()
for p in src["projetos"]:
    pid = p["id"]
    if pid in projetos:
        erro(f"Identificador de projeto repetido: {pid}")
    projetos[pid] = dict(p)
    proc = (p.get("processo") or "").strip()
    if not proc:
        linha = next((v for k, v in PROC_NOME.items() if norm(k)[:40] == norm(p["nome"])[:40]), None)
        if linha:
            enriquecer(projetos[pid], linha)
    if proc:
        if proc in vistos_p:
            erro(f"Processo repetido em projetos.json: {proc}")
        vistos_p.add(proc)
        if proc in PROC:
            enriquecer(projetos[pid], PROC[proc])
        else:
            aviso(f"{pid} ({proc}) não está na aba 'Atualização processos'; mantidos os dados atuais.")
    projetos[pid]["temas"] = p.get("temas") or temas_de(p)
nomes_usados = {norm(p["nome"])[:40] for p in src["projetos"]} | {norm(s["nome"])[:40] for s in src["sem_municipio"]}
novos = [k for k in PROC if k not in vistos_p and k not in {(s.get("processo") or "").strip() for s in src["sem_municipio"]}]
for k, v in PROC_NOME.items():
    if norm(k)[:40] not in nomes_usados:
        aviso(f"Linha sem processo na planilha que ainda não está em projetos.json: {k[:70]}")
for k in novos:
    aviso(f"Processo na planilha que ainda não está em projetos.json: {k} | {PROC[k]['NOME DO PROJETO'][:70]}")

sem = []
for s in src["sem_municipio"]:
    s = dict(s)
    row = PROC.get((s.get("processo") or "").strip())
    if row:
        tmp = {}
        enriquecer(tmp, row)
        s.update({k: tmp[k] for k in ("estagio", "orgao", "valor_nacional", "valor_se", "papel_sfda") if tmp.get(k)})
        if row.get("RESULTADOS ATÉ NOV./2026") and not s.get("resultados"):
            s["resultados"] = row["RESULTADOS ATÉ NOV./2026"]
        if tmp.get("vig_fim"):
            s["vig_fim"] = tmp["vig_fim"]
    sem.append(s)

municipios = {}
for pid, p in projetos.items():
    muns = p["municipios"]
    for m, nota in muns.items():
        if m not in NM:
            erro(f"{pid}: município fora da malha: {m!r}")
            continue
        e = {k: v for k, v in p.items() if k != "municipios"}
        e["municipios"] = sorted(muns)
        if nota:
            e["nota_local"] = nota
        municipios.setdefault(m, []).append(e)
for m in municipios:
    municipios[m].sort(key=lambda e: int(e["id"][1:]))


def centroide(nome):
    f = next(x for x in geo["features"] if x["properties"]["NM_MUN"] == nome)
    g = f["geometry"]
    polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]

    def anel(ring):
        a = cx = cy = 0
        for (x0, y0), (x1, y1) in zip(ring, ring[1:]):
            c = x0 * y1 - x1 * y0
            a += c
            cx += (x0 + x1) * c
            cy += (y0 + y1) * c
        return a / 2, ((cx / (6 * a), cy / (6 * a)) if a else ring[0])

    maior = max(polys, key=lambda p: abs(anel(p[0])[0]))
    x, y = anel(maior[0])[1]
    return [round(y, 5), round(x, 5)]


cent = {m: cent_fonte.get(m) or centroide(m) for m in municipios}

# ------------------------------------------------------------------ conferências
def conferir_total(rotulo, mapa, planilha, tol=0.5):
    if abs(mapa - planilha) > tol:
        erro(f"Total divergente em {rotulo}: mapa={mapa:,.2f} planilha={planilha:,.2f}")


def soma_aba(aba, col):
    return sum((r[col] or 0) for r in tabela(wp[aba]))


S = lambda chave, col: sum((r[col] or 0) for d in dados.values() for r in d[chave])
conferir_total("Garantia-Safra (valor)", S("gs", "valor"), soma_aba("Garantia-Safra", "valor_R$"))
conferir_total("Pronaf (contratos)", S("pronaf", "q"), soma_aba("Pronaf", "qtde_pronaf"))
conferir_total("Pronaf (valor)", S("pronaf", "v"), soma_aba("Pronaf", "valor_pronaf"), 1)
conferir_total("Proagro (contratos)", S("proagro", "c"), soma_aba("Proagro", "contratos"))
conferir_total("PNCF contratos", S("pncf", "c"), soma_aba("PNCF", "contratos"))
conferir_total("Fomento (novas famílias)", S("fomento", "novas"), soma_aba("Fomento Rural", "familias_novas_no_ano"))
conferir_total("Assentamentos (projetos)", sum(d["assent"]["n"] for d in dados.values()), soma_aba("Assentamentos municipio", "projetos") + len(PORT_ASS))
conferir_total("Assentamentos (lista)", sum(len(d["assent"]["lista"]) for d in dados.values()), len(tabela(wp["Assentamentos lista"])) + len(PORT_ASS))
if proinf_total:
    conferir_total("Proinf (convênios)", sum(len(d["proinf"]) for d in dados.values()), proinf_total[0])
    conferir_total("Proinf (valor)", sum(x["v"] for d in dados.values() for x in d["proinf"]), proinf_total[1], 0.01)
for ano, esp in ((2011, None), (2026, None)):
    pass
# PAA: total por ano do mapa x total por ano da planilha de programas
for ano in (2011, 2026):
    mapa_a = sum((r["agr"] or 0) for d in dados.values() for r in d["paa"] if r["ano"] == ano)
    plan_a = sum((v.get(ano) or 0) for v in paa_agr.values())
    conferir_total(f"PAA agricultores {ano}", mapa_a, plan_a)
conferir_total("PNCF comunidades", sum(len(d["pncf_com"]) for d in dados.values()), n_lin - n_dup - sum(1 for _ in []))
sem_terr = sorted(n for n in NM if not dados[n]["territorio"])
if sem_terr:
    aviso("Municípios sem território informado: " + ", ".join(sem_terr))

print("\n=== CONFERÊNCIA ===")
print(f"Projetos: {len(projetos)} | municípios com marcador: {len(municipios)} | programas sem município: {len(sem)}")
print(f"Proinf: {sum(len(d['proinf']) for d in dados.values())} convênios em {len(proinf)} municípios")
print(f"Assentamentos: {len(lista_por_cod)} na relação do Incra, {n_perim} com perímetro no SIGEF ({len(sigef['features'])} polígonos)")
print(f"PNCF: {sum(len(d['pncf_com']) for d in dados.values())} comunidades em {len(pncf_com)} municípios")
for a in avisos:
    print("AVISO:", a)
if erros:
    print()
    for e in erros:
        print("ERRO:", e)
    sys.exit("\nOs arquivos NÃO foram gravados. Corrija os erros acima e rode de novo.")

# ------------------------------------------------------------------ gravar
mapa = dict(municipios=municipios, centroids=cent, programas_sem_municipio=sem)
# campos internos da SFDA-SE que não são publicados no site
CAMPOS_INTERNOS = ("papel_sfda", "atuacao_sfda")
for lista in list(municipios.values()) + [sem]:
    for p_ in lista:
        for c_ in CAMPOS_INTERNOS:
            p_.pop(c_, None)
gravar_js(DATA / "projetos.js", "MAP_DATA", mapa)
(DATA / "projetos-por-municipio.json").write_text(json.dumps(mapa, ensure_ascii=False, indent=1), encoding="utf-8")
gravar_js(DATA / "politicas.js", "POLITICAS", dict(meta=meta_pol, dados=dados))
sigef_js = dict(sigef)
gravar_js(DATA / "assentamentos-geojson.js", "ASSENTAMENTOS_GEOJSON", sigef_js)
gravar_js(DATA / "meta.js", "META", dict(atualizado=datetime.date.today().strftime("%d/%m/%Y"), ano_ref=ANO_REF,
                                         territorios=list(CAB_T)))
print("\nArquivos gravados em data/: projetos.js, politicas.js, assentamentos-geojson.js, meta.js, projetos-por-municipio.json")
