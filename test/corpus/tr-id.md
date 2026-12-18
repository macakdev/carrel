# Hostile table rows

| ID                                    | x                                 |
| ------------------------------------- | --------------------------------- |
| IN-033 <tr id="x" onclick="alert(1)"> | <tr id="evil" onclick="alert(2)"> |

<table><tr id="raw" onclick="alert(3)" style="x"><td>cell</td></tr></table>
