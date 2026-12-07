import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { config } from '../../config/env';
import { useTheme } from '../../theme/ThemeContext';

function validCoordinate(point) {
  return point
    && Number.isFinite(Number(point.latitude))
    && Number(point.latitude) >= -90
    && Number(point.latitude) <= 90
    && Number.isFinite(Number(point.longitude))
    && Number(point.longitude) >= -180
    && Number(point.longitude) <= 180;
}

function safeJson(value) {
  return JSON.stringify(value).replace(/[<>&]/g, (character) => ({
    '<': '\\u003c',
    '>': '\\u003e',
    '&': '\\u0026',
  }[character]));
}

export function buildServicePartnerMapHtml({ site, nearbyPartners = [], assigned }) {
  const locations = {
    site: validCoordinate(site) ? site : null,
    nearbyPartners: nearbyPartners.filter((point) => validCoordinate(point)),
    assigned: assigned && validCoordinate(assigned.location) ? assigned.location : null,
  };
  const center = locations.site || locations.assigned || locations.nearbyPartners[0] || {
    latitude: 0,
    longitude: 0,
  };
  return `<!doctype html>
<html><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<link href="https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.css" rel="stylesheet">
<style>html,body,#map{height:100%;margin:0;padding:0;overflow:hidden}.marker{width:18px;height:18px;border:3px solid white;border-radius:50%;box-shadow:0 1px 5px #333}.site{background:#2563eb}.partner{background:#16a34a}.nearby{background:#f97316;width:12px;height:12px}</style>
</head><body><div id="map"></div>
<script src="https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>
<script>
const data=${safeJson(locations)};
const key=${safeJson(config.mapTilerApiKey)};
const map=new maplibregl.Map({container:'map',style:'https://api.maptiler.com/maps/streets-v2/style.json?key='+encodeURIComponent(key),center:[${Number(center.longitude)},${Number(center.latitude)}],zoom:12,attributionControl:false});
function marker(point,kind){const element=document.createElement('div');element.className='marker '+kind;new maplibregl.Marker({element}).setLngLat([Number(point.longitude),Number(point.latitude)]).addTo(map);}
map.on('load',function(){
  if(data.site) marker(data.site,'site');
  data.nearbyPartners.forEach(function(point){marker(point,'nearby');});
  if(data.assigned){
    marker(data.assigned,'partner');
    if(data.site){
      map.addSource('assigned-route',{type:'geojson',data:{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:[[Number(data.assigned.longitude),Number(data.assigned.latitude)],[Number(data.site.longitude),Number(data.site.latitude)]]}}});
      map.addLayer({id:'assigned-route-line',type:'line',source:'assigned-route',paint:{'line-color':'#16a34a','line-width':3,'line-dasharray':[2,2]}});
    }
  }
});
</script></body></html>`;
}

export function ServicePartnerMap({ site, nearbyPartners = [], assigned }) {
  const { colors, radius, type } = useTheme();
  const [failed, setFailed] = useState(false);
  const mapKey = config.mapTilerApiKey;
  const html = useMemo(
    () => buildServicePartnerMapHtml({ site, nearbyPartners, assigned }),
    [site, nearbyPartners, assigned],
  );
  if (!mapKey) {
    return (
      <View style={[styles.message, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card }]}>
        <Text style={[type.body, { color: colors.textSecondary }]}>
          Map unavailable. Set MAPTILER_API_KEY in the local app environment to enable maps.
        </Text>
      </View>
    );
  }
  if (failed) {
    return (
      <View style={[styles.message, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card }]}>
        <Text style={[type.body, { color: colors.textSecondary }]}>
          Map tiles could not load. Check the network and MapTiler key.
        </Text>
      </View>
    );
  }
  return (
    <View style={[styles.container, { borderRadius: radius.card, borderColor: colors.border }]}>
      <WebView
        source={{ html }}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        onError={() => setFailed(true)}
        onHttpError={(event) => {
          if (event.nativeEvent.statusCode >= 400) setFailed(true);
        }}
        style={styles.map}
      />
      <Text style={[type.small, styles.caption, { color: colors.textSecondary, backgroundColor: colors.surface }]}>
        Nearby locations are approximate. Precise live location is shared only after assignment.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { height: 245, overflow: 'hidden', borderWidth: 1 },
  map: { flex: 1 },
  caption: { paddingHorizontal: 10, paddingVertical: 6 },
  message: { padding: 14, borderWidth: 1 },
});
