import { space } from '../../theme/tokens';
import React from 'react';
import {View,Text,Button} from 'react-native';
export default class ErrorBoundary extends React.Component<{children:React.ReactNode},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 render(){return this.state.failed?<View style={{flex:1,justifyContent:'center',padding:space(24)}}><Text>Something went wrong. Retry the application.</Text><Button title="Retry" onPress={()=>this.setState({failed:false})}/></View>:this.props.children;}
}
