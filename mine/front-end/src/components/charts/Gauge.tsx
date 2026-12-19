import { dimension, font } from '../../theme/tokens';
import React from 'react';
import {Text,View} from 'react-native';
import Svg,{Circle} from 'react-native-svg';
import {useTheme} from '../../theme';
export default function Gauge({score,color}:{score:number;color:string}){const {c}=useTheme();const value=Math.max(0,Math.min(100,score));const length=2*Math.PI*72;return <View accessible accessibilityLabel={`Score ${value} percent`} style={{width:dimension(168),height:dimension(168),alignItems:'center',justifyContent:'center'}}><Svg width={168} height={168} style={{position:'absolute'}}><Circle cx={84} cy={84} r={72} stroke={c.line} strokeWidth={12} fill="none"/><Circle cx={84} cy={84} r={72} stroke={color} strokeWidth={12} fill="none" strokeDasharray={`${length} ${length}`} strokeDashoffset={length*(1-value/100)} rotation={-90} originX={84} originY={84}/></Svg><Text style={{fontSize:font(36),color:c.text,fontWeight:'800'}}>{value}%</Text></View>;}
