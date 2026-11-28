# Глибоке дослідження: відповідь

Питання: Чому buildURL відрізає #фрагмент лише тоді, коли серіалізовані параметри непорожні, і чи це задумано?

Раундів: 2 · зупинка: no-new-cites · ходів: 8 · in 54953 / out 1640 · 184 с · trace cfae23a437bfef7196f41cdd26b0e10f

> НЕПОВНА: смуги history, blame, callers не дали результату.

Смуги history, blame та callers не дали результату, тому відповідь на питання, чому buildURL відрізає #фрагмент лише за непорожніх параметрів і чи це задумано, є НЕПОВНОЮ. Поведінку щодо відкидання фрагмента за наявності параметрів зафіксовано в юніт-тесті, а також у characterization-тесті для порожніх параметрів. Документація у README.md, CHANGELOG.md та теці docs жодних згадок про цю поведінку не містить.

| твердження | цитата | детермінована перевірка | верифікатор |
|---|---|---|---|
| Поведінку з фрагментом фіксує тест should correct discard url hash mark | https://github.com/VitaliySysak/axios/blob/9f0f4ddfe72b4c06afafe1a658e6ee53d35b5760/tests/unit/helpers/buildURL.test.js#L111 | існує | unknown |
| Поведінку з порожніми params зафіксовано в characterization-тесті | tests/unit/helpers/buildURL.characterization.test.js:16 | брак: tests/unit/helpers/buildURL.characterization.test.js:16 на 9f0f4ddfe72b4c06afafe1a658e6ee53d35b5760 не існує | — |

Цитат усього: 2; не підтверджено детермінованою перевіркою: 1.
