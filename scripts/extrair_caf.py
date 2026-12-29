#!/usr/bin/env python3
"""Extrai de Sergipe os dados do Relatório Mensal do CAF (DCAF/MDA) para fonte/caf-sergipe.json.

Uso:  python3 scripts/extrair_caf.py caminho/Relatorio_Mensal.xlsx
Depois rode:  python3 scripts/atualizar_dados.py

A planilha nacional é grande e não precisa ficar no repositório. Só o recorte de Sergipe é gravado.
Cada aba traz blocos lado a lado, por isso as colunas são lidas pelo cabeçalho e os municípios, pelo código IBGE.
Para proteger pessoas físicas, empreendimentos familiares não são nomeados: entram apenas na contagem.
"""
import json, re, sys, warnings
from pathlib import Path
warnings.filterwarnings("ignore")
from openpyxl import load_workbook

if len(sys.argv) < 2:
    sys.exit(__doc__)
wb = load_workbook(sys.argv[1], read_only=True, data_only=True)
UF = "SE"

def extraido(ws):
    for r in ws.iter_rows(min_row=1, max_row=3, values_only=True):
        for c in r:
            m = re.search(r"Extra[ií]do em:\s*(\d\d/\d\d/\d{4})", str(c or ""))
            if m: return m.group(1)
    return None

datas = {n: extraido(wb[n]) for n in ["GERAL", "CARACTERIZACAO", "ATIVIDADE", "GENERO E JOVENS", "PESSOA JURIDICA"]}
if len(set(datas.values())) != 1 or None in datas.values():
    sys.exit(f"As abas têm datas de extração diferentes ou ausentes: {datas}")
data_ext = next(iter(datas.values()))

def linhas(aba, col_uf, ini=5):
    return [r for r in wb[aba].iter_rows(min_row=ini, values_only=True) if len(r) > col_uf and r[col_uf] == UF]

mun = {}
def M(cod, nome):
    return mun.setdefault(str(cod), {"ibge": str(cod), "nome": nome})

for r in linhas("GERAL", 0):
    d = M(r[1], r[2]); d.update(urbano=r[3], periurbano=r[4], rural=r[5], pf=r[6])
for r in linhas("CARACTERIZACAO", 0):
    d = M(r[1], r[2]); d.update(pnra=r[3], pncf=r[4], quilombola=r[5], indigena=r[6], outros_povos=r[7], demais=r[8], carac_total=r[9])
for r in linhas("ATIVIDADE", 0):
    d = M(r[1], r[2]); d.update(agro=r[3], aquicultura=r[4], silvicultura=r[5], extrativista=r[6], pesca=r[7], ativ_total=r[8])
for r in linhas("GENERO E JOVENS", 0):
    d = M(r[1], r[2]); d.update(mulheres=r[3], homens=r[4])
for r in linhas("GENERO E JOVENS", 6):          # bloco dos jovens: municípios em outra ordem, por isso o código IBGE
    d = M(r[7], r[8]); d.update(jovens_mulheres=r[9], jovens_homens=r[10])
pj_mun = {}
for r in linhas("GERAL", 8):                    # bloco das pessoas jurídicas
    pj_mun[str(r[9])] = r[11]

entidades = {}
for r in wb["PESSOA JURIDICA"].iter_rows(min_row=6, values_only=True):
    if r[1] != UF: continue
    cod = str(r[2])
    if r[0] == "Empreendimento Familiar":
        entidades.setdefault(cod, {"lista": [], "emp_familiares": 0})["emp_familiares"] += 1
        continue
    entidades.setdefault(cod, {"lista": [], "emp_familiares": 0})["lista"].append(dict(
        tipo=r[0], cnpj=str(r[4]).zfill(14), nome=r[5], com_caf=r[6], sem_caf=r[7], total=r[8], fem=r[9], masc=r[10]))

for cod, d in mun.items():
    e = entidades.get(cod, {"lista": [], "emp_familiares": 0})
    d["pj"] = pj_mun.get(cod, 0)
    d["entidades"] = sorted(e["lista"], key=lambda x: (x["tipo"], x["nome"]))
    d["emp_familiares"] = e["emp_familiares"]

emissoras = [dict(cnpj=str(r[1]).zfill(14), nome=r[2], ativo=r[3], inativo=r[4]) for r in linhas("ENTIDADE EMISSORA", 0, 5)]

saida = dict(
    fonte="MDA, Departamento de Cadastro Nacional da Agricultura Familiar (DCAF), Relatório Mensal do CAF",
    extraido_em=data_ext,
    municipios=sorted(mun.values(), key=lambda x: x["ibge"]),
    emissoras_resumo=dict(entidades=len(emissoras), cadastros_ativos=sum(e["ativo"] or 0 for e in emissoras), cadastros_inativos=sum(e["inativo"] or 0 for e in emissoras)))
dest = Path(__file__).resolve().parent.parent / "fonte" / "caf-sergipe.json"
dest.write_text(json.dumps(saida, ensure_ascii=False, indent=1), encoding="utf-8")
tot = sum(m.get("pf", 0) for m in mun.values())
print(f"{len(mun)} municípios, {tot} CAFs de pessoa física, {sum(m['pj'] for m in mun.values())} de pessoa jurídica, extraído em {data_ext}. Gravado em {dest}")
