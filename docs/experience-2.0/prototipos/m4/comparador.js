(function(){
  var q=new URLSearchParams(location.search), solo=q.get("solo");
  if(solo){
    document.body.classList.add("solo");
    document.querySelectorAll(".fila-cmp").forEach(function(s){
      var tiene=s.querySelector("#"+CSS.escape(solo)); if(!tiene){s.classList.add("oculto");return}
      s.querySelectorAll(".celda").forEach(function(c){ if(!c.querySelector("#"+CSS.escape(solo))) c.classList.add("oculto") });
    });
    return;
  }
  var f="todo", t=null;
  function aplicar(){
    document.querySelectorAll(".fila-cmp").forEach(function(s){
      var ok=(f==="todo"||s.dataset.pantalla===f)&&(!t||s.dataset.tema===t);
      s.classList.toggle("oculto",!ok);
    });
  }
  document.querySelectorAll(".filtros button").forEach(function(b){
    b.addEventListener("click",function(){
      if(b.dataset.f){f=b.dataset.f; document.querySelectorAll("[data-f]").forEach(function(x){x.classList.toggle("on",x===b)})}
      if(b.dataset.t){t=(t===b.dataset.t)?null:b.dataset.t; document.querySelectorAll("[data-t]").forEach(function(x){x.classList.toggle("on",x.dataset.t===t)})}
      aplicar();
    });
  });
})();
