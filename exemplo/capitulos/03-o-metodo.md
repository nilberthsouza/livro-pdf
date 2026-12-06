# O método em quatro passos

O caminho é sempre o mesmo, e cada etapa tem um número para você ajustar.

![Fluxo do preparo: moer, medir, extrair, servir](fluxo.png)

## 1. Meça a proporção

A conta básica é a proporção entre a água e o café:

$$ \frac{\text{água (g)}}{\text{café (g)}} = 16 $$

Para uma xícara de 250 g de água, use `250 / 16`, ou seja, cerca de 15,6 g de café. Se quiser calcular sem pensar, um script de três linhas resolve:

```python
def cafe_para(agua_g, proporcao=16):
    """Gramas de café para uma quantidade de água."""
    return round(agua_g / proporcao, 1)

print(cafe_para(250))  # 15.6
```

## 2. Modo de fazer

1. Aqueça a água até quase ferver (cerca de 93 °C).
2. Moa o café na textura de sal grosso.
3. Molhe o filtro e descarte a água.
4. Despeje em círculos lentos, sem encostar nas bordas.
5. Sirva em até quatro minutos.

> [!ATENÇÃO] Água fervendo queima o café e deixa o sabor amargo. Espere trinta segundos depois de desligar o fogo.
